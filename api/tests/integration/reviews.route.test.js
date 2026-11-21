
import {
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import express from "express";
import request from "supertest";
import mongoose from "mongoose";

vi.mock("../../services/song-genres.js", () => ({
  getSongGenres: vi.fn(async () => ({})),
}));

// Mock authentication so tests don't require Better Auth login.
const testUsers = vi.hoisted(() => ({ ids: [] }));

vi.mock("../../middleware/require-session.js", () => ({
  requireSession(req, _res, next) {
    const index = req.headers["x-test-user"] === "two" ? 1 : 0;

    req.authSession = {
      user: { id: testUsers.ids[index] },
    };

    next();
  },
}));

// Mock Deezer to avoid real external API requests.
vi.mock("../../services/deezer.js", () => {
  class DeezerError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  return {
    DeezerError,
    deezerService: {
      getTrack: vi.fn(),
    },
  };
});

import reviewRouter from "../../routes/reviews.js";
import { deezerService, DeezerError } from "../../services/deezer.js";
import { getSongGenres } from "../../services/song-genres.js";
import Song from "../../models/song.js";
import Review from "../../models/review.js";
import Profile from "../../models/profile.js";

// Create a small Express application for testing.
const app = express();

app.use(express.json());
app.use("/api/reviews", reviewRouter);

app.use((error, _req, res, _next) => {
  res.status(500).json({
    error: "Internal server error",
  });
});

// Test request payload.
const trackId = "987654321012";

const payload = {
  provider: "deezer",
  trackId,
  rating: 4.5,
  text: "A very good song",
};

// Fake Deezer metadata matching the Song schema.
const metadata = {
  provider: "deezer",
  providerTrackId: trackId,
  title: "Example Song",
  artist: {
    providerArtistId: "101",
    name: "Example Artist",
  },
  release: {
    providerReleaseId: "202",
    title: "Example Album",
  },
  durationSeconds: 210,
  explicit: false,
  externalUrl: "https://www.deezer.com/track/987654321012",
  metadataFetchedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const songFilter = {
  provider: "deezer",
  providerTrackId: trackId,
};

let profiles;

// Helper to send a review request.
function postReview(user = "one", body = payload) {
  return request(app)
    .post("/api/reviews")
    .set("x-test-user", user)
    .send(body);
}

// Connect to the dedicated test database.
beforeAll(async () => {
  const uri = process.env.MONGODB_URI;

  const dbName = uri && new URL(uri).pathname.slice(1);

  if (dbName !== "echosystem_test") {
    throw new Error(
      "Refusing to run review tests outside echosystem_test"
    );
  }

  await mongoose.connect(uri);

  // Explicitly create collections and indexes.
  await Promise.all([
    Song.createCollection(),
    Review.createCollection(),
    Profile.createCollection(),
  ]);

  await Promise.all([
    Song.createIndexes(),
    Review.createIndexes(),
    Profile.createIndexes(),
  ]);
});

// Reset the test data before every test.
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();

  await Promise.all([
    Review.deleteMany({}),
    Song.deleteMany({}),
    Profile.deleteMany({}),
  ]);

  testUsers.ids = [
    new mongoose.Types.ObjectId().toString(),
    new mongoose.Types.ObjectId().toString(),
  ];

  profiles = await Profile.create([
    {
      userId: testUsers.ids[0],
      username: "reviewtest_one",
      displayName: "Review Test One",
    },
    {
      userId: testUsers.ids[1],
      username: "reviewtest_two",
      displayName: "Review Test Two",
    },
  ]);
  await mongoose.connection.db.collection("user").insertMany(
    profiles.map(({ userId }) => ({
      _id: userId,
      email: `review-create-${userId.toHexString()}@example.invalid`,
    }))
  );

  deezerService.getTrack.mockResolvedValue({ ...metadata });
});

afterEach(async () => {
  vi.restoreAllMocks();

  await mongoose.connection.db.collection("user").deleteMany({
    _id: {
      $in: testUsers.ids.map((id) => new mongoose.Types.ObjectId(id)),
    },
  });
});

// Clean up after all tests.
afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await Promise.all([
      Review.deleteMany({}),
      Song.deleteMany({}),
      Profile.deleteMany({}),
    ]);

    await mongoose.disconnect();
  }
});

describe("POST /api/reviews - MongoDB transactions", () => {
  it("saves optional genre metadata alongside a newly reviewed song", async () => {
    getSongGenres.mockResolvedValueOnce({
      genres: ["rock"], genreSource: "musicbrainz",
      musicBrainzRecordingId: "12345678-1234-1234-1234-123456789012",
      genresFetchedAt: new Date(),
    });
    const response = await postReview();
    expect(response.status).toBe(201);
    expect((await Song.findOne(songFilter)).genres).toEqual(["rock"]);
  });

  // TEST 1
  it("creates a new Song and its first Review", async () => {
    const response = await postReview();

    expect(response.status).toBe(201);

    const song = await Song.findOne(songFilter);

    const reviews = await Review.find({
      songId: song?._id,
    });

    expect(song).not.toBeNull();
    expect(reviews).toHaveLength(1);

    expect(reviews[0].profileId.toString()).toBe(
      profiles[0]._id.toString()
    );

    expect(response.body.review.songId).toBe(
      song._id.toString()
    );
  });

  // TEST 2
  it("rolls back the new Song if Review creation fails", async () => {
    let transactionActive = false;
    let pendingSong = null;

    const createReviewSpy = vi
      .spyOn(Review, "create")
      .mockImplementationOnce(async (_documents, options) => {
        transactionActive = options.session.inTransaction();

        pendingSong = await Song.findOne(songFilter)
          .session(options.session);

        throw new Error("Simulated review write failure");
      });

    const response = await postReview();

    expect(createReviewSpy).toHaveBeenCalledTimes(1);
    expect(transactionActive).toBe(true);
    expect(pendingSong).not.toBeNull();
    expect(response.status).toBe(500);
    expect(await Song.countDocuments(songFilter)).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
  });

  // TEST 3
  it("adds a Review to an existing Song", async () => {
    const existingSong = await Song.create(metadata);

    const response = await postReview();

    expect(response.status).toBe(201);

    expect(
      await Song.countDocuments(songFilter)
    ).toBe(1);

    const review = await Review.findOne({
      profileId: profiles[0]._id,
    });

    expect(review.songId.toString()).toBe(
      existingSong._id.toString()
    );

    expect(deezerService.getTrack).not.toHaveBeenCalled();
  });

  // TEST 4
  it("preserves an existing Song when a new Review fails", async () => {
    const existingSong = await Song.create(metadata);

    await Review.create({
      profileId: profiles[0]._id,
      songId: existingSong._id,
      rating: 4,
      text: "Original review",
    });

    vi.spyOn(Review, "create").mockRejectedValueOnce(
      new Error("Simulated review write failure")
    );

    const response = await postReview("two");

    expect(response.status).toBe(500);

    expect(
      await Song.countDocuments(songFilter)
    ).toBe(1);

    const reviews = await Review.find({
      songId: existingSong._id,
    });

    expect(reviews).toHaveLength(1);
    expect(reviews[0].text).toBe("Original review");
  });

  // TEST 5
  it("returns 409 when the same user reviews twice", async () => {
    const first = await postReview();

    expect(first.status).toBe(201);

    const duplicate = await postReview();

    expect(duplicate.status).toBe(409);

    expect(
      await Song.countDocuments(songFilter)
    ).toBe(1);

    expect(
      await Review.countDocuments()
    ).toBe(1);
  });

  // TEST 6
  it.each([
    ["an invalid rating", { rating: 9 }],
    ["the retired annotations field", { annotations: [] }],
  ])("rejects %s", async (_description, fields) => {
    const response = await postReview("one", {
      ...payload,
      ...fields,
    });

    expect(response.status).toBe(400);

    expect(
      await Song.countDocuments()
    ).toBe(0);

    expect(
      await Review.countDocuments()
    ).toBe(0);

    expect(deezerService.getTrack).not.toHaveBeenCalled();
  });

  // TEST 7
  it("does not save anything if Deezer fails", async () => {
    deezerService.getTrack.mockRejectedValueOnce(
      new DeezerError(
        502,
        "DEEZER_UPSTREAM_ERROR",
        "Failed to fetch"
      )
    );

    const response = await postReview();

    expect(response.status).toBe(502);

    expect(
      await Song.countDocuments()
    ).toBe(0);

    expect(
      await Review.countDocuments()
    ).toBe(0);
  });

  // TEST 8
  it("handles simultaneous first reviews without duplicating Song", async () => {
    const results = await Promise.all([
      postReview("one"),
      postReview("two"),
    ]);

    expect(
      results.map((r) => r.status).sort()
    ).toEqual([201, 201]);

    const song = await Song.findOne(songFilter);

    expect(
      await Song.countDocuments(songFilter)
    ).toBe(1);

    expect(
      await Review.countDocuments({
        songId: song._id,
      })
    ).toBe(2);
  });

  // TEST 9
  it.each([
    ["invalid ISRC", { isrc: "invalid" }],
    ["invalid URL", { externalUrl: "javascript:alert(1)" }],
    ["oversized title", { title: "x".repeat(501) }],
  ])("returns 502 for %s from Deezer", async (_description, invalidFields) => {
    deezerService.getTrack.mockResolvedValueOnce({
      ...metadata,
      ...invalidFields,
    });

    const response = await postReview();

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe("DEEZER_BAD_RESPONSE");
    expect(await Song.countDocuments(songFilter)).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
  });
});
