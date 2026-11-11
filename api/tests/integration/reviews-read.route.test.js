import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import ReviewComment from "../../models/review-comment.js";
import Song from "../../models/song.js";
import reviewRouter from "../../routes/reviews.js";
import { requireSession } from "../../middleware/require-session.js";
import Review from "../../models/review.js";
import Profile from "../../models/profile.js";

// Public reads must work even when authentication would reject the request.
vi.mock("../../middleware/require-session.js", () => ({
  requireSession: vi.fn((_req, res) => {
    res.status(401).json({ error: "Unauthorized" });
  }),
}));


const app = express();
app.use(express.json());
app.use("/api/reviews", reviewRouter);
app.use((error, _req, res, _next) => {
  res.status(500).json({ error: "Internal server error" });
});

let profile;
let review;
let profileId;
let reviewId;

beforeAll(async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.MONGODB_URI !==
    "mongodb://mongo:27017/echosystem_test"
  ) {
    throw new Error("Review tests require the isolated test database.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  await Profile.createCollection();
  await Review.createCollection();
  await ReviewComment.createCollection();
  await Profile.createIndexes();
  await Review.createIndexes();
  await ReviewComment.createIndexes();
});

beforeEach(async () => {
  vi.clearAllMocks();

  profileId = new mongoose.Types.ObjectId();
  reviewId = new mongoose.Types.ObjectId();

  profile = await Profile.create({
    _id: profileId,
    userId: new mongoose.Types.ObjectId(),
    username: `reader_${profileId.toString().slice(-16)}`,
    displayName: "Review Author",
    avatarUrl: "https://example.com/avatar.png",
    bio: "Not part of the review author response",
    favoriteGenres: ["Jazz"],
  });

  review = await Review.create({
    _id: reviewId,
    profileId,
    songId: new mongoose.Types.ObjectId(),
    rating: 4.25,
    text: "A thoughtful song.",
  });
});

afterEach(async () => {
  await ReviewComment.deleteMany({ reviewId });
  await Review.deleteMany({
    _id: { $in: [reviewId, ...extraReviewIds] },
  });

  await Profile.deleteOne({ _id: profileId });

  extraReviewIds.length = 0;
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("GET /api/reviews/:reviewId", () => {
  it("returns a review and public author fields without authentication", async () => {
    const response = await request(app)
      .get(`/api/reviews/${reviewId}`);

    expect(response.status).toBe(200);
    expect(requireSession).not.toHaveBeenCalled();

    expect(response.body.review).toMatchObject({
      _id: reviewId.toString(),
      profileId: profileId.toString(),
      songId: review.songId.toString(),
      rating: 4.25,
      text: "A thoughtful song.",
    });

    expect(response.body.review.author).toEqual({
      _id: profileId.toString(),
      username: profile.username,
      displayName: "Review Author",
      avatarUrl: "https://example.com/avatar.png",
    });

    expect(response.body.review).not.toHaveProperty("__v");
    expect(response.body.review.createdAt).toBeDefined();
    expect(response.body.review.updatedAt).toBeDefined();
  });

  it("returns multiple anonymized reviews of the same song with no author", async () => {
    const second = await Review.create({
      profileId: new mongoose.Types.ObjectId(),
      songId: review.songId,
      rating: 3,
      text: "A second review of the same song.",
    });
    extraReviewIds.push(second._id);

    await Review.collection.updateMany(
      { _id: { $in: [reviewId, second._id] } },
      { $set: { profileId: null } }
    );

    const detail = await request(app).get(`/api/reviews/${reviewId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.review).toMatchObject({ profileId: null, author: null });

    const listing = await request(app)
      .get("/api/reviews")
      .query({ songId: review.songId.toHexString() });
    expect(listing.status).toBe(200);
    expect(listing.body.reviews).toHaveLength(2);
    expect(listing.body.reviews).toEqual(expect.arrayContaining(
      [reviewId, second._id].map((id) => expect.objectContaining({
        _id: id.toHexString(),
        profileId: null,
        author: null,
      }))
    ));
  });

  it.each([
    "invalid",
    "123",
    "z".repeat(24),
  ])("rejects malformed review ID %s", async (id) => {
    const response = await request(app)
      .get(`/api/reviews/${id}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Invalid review ID");
  });

  it("returns 404 for a missing review", async () => {
    const missingId = new mongoose.Types.ObjectId();

    const response = await request(app)
      .get(`/api/reviews/${missingId}`);

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Review not found");
  });

  it("returns the review with a null author when its profile is missing", async () => {
    await Profile.deleteOne({ _id: profileId });

    const response = await request(app)
      .get(`/api/reviews/${reviewId}`);

    expect(response.status).toBe(200);
    expect(response.body.review._id).toBe(reviewId.toString());
    expect(response.body.review.author).toBeNull();
  });
});

describe("Review creation authentication", () => {
  it("still rejects unauthenticated creation", async () => {
    const response = await request(app)
      .post("/api/reviews")
      .send({});

    expect(response.status).toBe(401);
    expect(requireSession).toHaveBeenCalledTimes(1);
  });
});

const extraReviewIds = [];

async function createExtraReview(overrides = {}) {
  const _id = new mongoose.Types.ObjectId();
  extraReviewIds.push(_id);

  return Review.create({
    _id,
    profileId,
    songId: new mongoose.Types.ObjectId(),
    rating: 4,
    text: "Another review.",
    ...overrides,
  });
}

describe("GET /api/reviews", () => {
  it("filters by song and returns public author fields", async () => {
    await createExtraReview();

    const response = await request(app)
      .get("/api/reviews")
      .query({ songId: review.songId.toString() });

    expect(response.status).toBe(200);
    expect(requireSession).not.toHaveBeenCalled();
    expect(response.body.total).toBe(1);
    expect(response.body.page).toBe(1);
    expect(response.body.pageSize).toBe(10);
    expect(response.body.hasMore).toBe(false);
    expect(response.body.reviews).toHaveLength(1);
    expect(response.body.reviews[0]._id).toBe(reviewId.toString());

    expect(response.body.reviews[0].author).toEqual({
      _id: profileId.toString(),
      username: profile.username,
      displayName: "Review Author",
      avatarUrl: "https://example.com/avatar.png",
    });

    expect(response.body.reviews[0]).not.toHaveProperty("__v");
  });

  it("returns an empty page without saving an unreviewed Deezer track", async () => {
    const trackId = BigInt(`0x${reviewId.toHexString()}`).toString();
    const songFilter = { provider: "deezer", providerTrackId: trackId };

    const response = await request(app)
      .get("/api/reviews")
      .query({ provider: "deezer", trackId, page: 2, limit: 5 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      reviews: [],
      page: 2,
      pageSize: 5,
      total: 0,
      hasMore: false,
    });
    expect(await Song.exists(songFilter)).toBeNull();
  });

  it("returns reviews for a saved Deezer track", async () => {
    const trackId = BigInt(`0x${reviewId.toHexString()}`).toString();

    try {
      await Song.create({
        _id: review.songId,
        provider: "deezer",
        providerTrackId: trackId,
        title: "Test track",
        artist: { providerArtistId: "1", name: "Test artist" },
        release: { providerReleaseId: "2", title: "Test release" },
        durationSeconds: 180,
        explicit: false,
        externalUrl: `https://www.deezer.com/track/${trackId}`,
        metadataFetchedAt: new Date(),
      });

      const response = await request(app)
        .get("/api/reviews")
        .query({ provider: "deezer", trackId });

      expect(response.status).toBe(200);
      expect(response.body.total).toBe(1);
      expect(response.body.reviews.map(({ _id }) => _id)).toEqual([
        reviewId.toString(),
      ]);
    } finally {
      await Song.deleteOne({ _id: review.songId });
    }
  });

  it("filters by profile and excludes other authors", async () => {
    await createExtraReview({
      profileId: new mongoose.Types.ObjectId(),
    });

    const response = await request(app)
      .get("/api/reviews")
      .query({ profileId: profileId.toString() });

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.reviews).toHaveLength(1);
    expect(response.body.reviews[0]._id).toBe(reviewId.toString());
  });

  it("paginates newest first with an ID tie-breaker", async () => {
    const sameTime = new Date("2026-01-01T00:00:00.000Z");

    await Review.collection.updateOne(
      { _id: reviewId },
      { $set: { createdAt: sameTime } }
    );

    const tied = await createExtraReview({ createdAt: sameTime });
    const newest = await createExtraReview({
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
    });

    const tiedIds = [
      reviewId.toString(),
      tied._id.toString(),
    ].sort().reverse();

    const firstPage = await request(app)
      .get("/api/reviews")
      .query({
        profileId: profileId.toString(),
        page: 1,
        limit: 2,
      });

    expect(firstPage.status).toBe(200);
    expect(firstPage.body.total).toBe(3);
    expect(firstPage.body.pageSize).toBe(2);
    expect(firstPage.body.hasMore).toBe(true);
    expect(firstPage.body.reviews.map((item) => item._id)).toEqual([
      newest._id.toString(),
      tiedIds[0],
    ]);

    const secondPage = await request(app)
      .get("/api/reviews")
      .query({
        profileId: profileId.toString(),
        page: 2,
        limit: 2,
      });

    expect(secondPage.status).toBe(200);
    expect(secondPage.body.page).toBe(2);
    expect(secondPage.body.total).toBe(3);
    expect(secondPage.body.hasMore).toBe(false);
    expect(secondPage.body.reviews.map((item) => item._id)).toEqual([
      tiedIds[1],
    ]);
  });

  it("returns an empty listing when nothing matches", async () => {
    const response = await request(app)
      .get("/api/reviews")
      .query({ songId: new mongoose.Types.ObjectId().toString() });

    expect(response.status).toBe(200);
    expect(response.body.reviews).toEqual([]);
    expect(response.body.total).toBe(0);
    expect(response.body.hasMore).toBe(false);
  });

  it("returns a null author when the profile is missing", async () => {
    await Profile.deleteOne({ _id: profileId });

    const response = await request(app)
      .get("/api/reviews")
      .query({ songId: review.songId.toString() });

    expect(response.status).toBe(200);
    expect(response.body.reviews).toHaveLength(1);
    expect(response.body.reviews[0].author).toBeNull();
  });

  it.each([
    ["no filter", ""],
    [
      "both filters",
      "songId=000000000000000000000101&profileId=000000000000000000000102",
    ],
    ["invalid ID", "songId=invalid"],
    [
      "repeated filter",
      "songId=000000000000000000000101&songId=000000000000000000000102",
    ],
    ["zero page", "page=0"],
    ["fractional page", "page=1.5"],
    ["page above limit", "page=1001"],
    ["zero limit", "limit=0"],
    ["limit above maximum", "limit=26"],
    ["repeated page", "page=1&page=2"],
    ["unknown parameter", "unexpected=value"],
    ["missing provider", "trackId=123"],
    ["missing track ID", "provider=deezer"],
    ["unsupported provider", "provider=spotify&trackId=123"],
    ["invalid track ID", "provider=deezer&trackId=abc"],
    ["repeated track ID", "provider=deezer&trackId=123&trackId=456"],
    [
      "mixed song and provider filters",
      "songId=000000000000000000000101&provider=deezer&trackId=123",
    ],
  ])("rejects %s", async (description, query) => {
    const filter =
      description === "no filter" ||
        description === "both filters" ||
        description === "invalid ID" ||
        description === "repeated filter"
        ? ""
        : `songId=${review.songId}&`;

    const response = await request(app)
      .get(`/api/reviews?${filter}${query}`);

    expect(response.status).toBe(400);
    expect(requireSession).not.toHaveBeenCalled();
  });
});

describe("GET /api/reviews/:reviewId/comments", () => {
  function getComments(id = reviewId, query = {}) {
    return request(app).get(`/api/reviews/${id}/comments`).query(query);
  }

  it("lists comments publicly, oldest first, with a stable tie-breaker", async () => {
    const sameTime = new Date("2026-01-01T00:00:00.000Z");
    const [first, second, newest] = await ReviewComment.create([
      { reviewId, profileId, text: "First", createdAt: sameTime },
      { reviewId, profileId, text: "Second", createdAt: sameTime },
      {
        reviewId,
        profileId,
        text: "Newest",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      },
    ]);

    const tiedIds = [first.id, second.id].sort();

    const pageOne = await getComments(reviewId, { page: 1, limit: 2 });

    expect(pageOne.status).toBe(200);
    expect(requireSession).not.toHaveBeenCalled();
    expect(pageOne.body).toMatchObject({
      page: 1,
      pageSize: 2,
      total: 3,
      hasMore: true,
    });
    expect(pageOne.body.comments.map(({ _id }) => _id)).toEqual(tiedIds);
    expect(pageOne.body.comments[0].author).toEqual({
      _id: profileId.toString(),
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
    });

    const pageTwo = await getComments(reviewId, { page: 2, limit: 2 });

    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.hasMore).toBe(false);
    expect(pageTwo.body.comments.map(({ _id }) => _id)).toEqual([newest.id]);
  });

  it("returns an empty list for a review without comments", async () => {
    const response = await getComments();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      comments: [],
      page: 1,
      pageSize: 10,
      total: 0,
      hasMore: false,
    });
  });

  it("returns null for a missing author", async () => {
    await ReviewComment.create({
      reviewId,
      profileId: new mongoose.Types.ObjectId(),
      text: "Comment by a missing profile.",
    });

    const response = await getComments();

    expect(response.status).toBe(200);
    expect(response.body.comments).toHaveLength(1);
    expect(response.body.comments[0].author).toBeNull();
  });

  it.each([
    { page: 0 },
    { page: 1001 },
    { limit: 26 },
    { limit: "1.5" },
    { unexpected: "value" },
  ])("rejects invalid query %j", async (query) => {
    expect((await getComments(reviewId, query)).status).toBe(400);
  });

  it("returns 400 for a malformed review ID", async () => {
    expect((await getComments("invalid")).status).toBe(400);
  });

  it("returns 404 for a missing review", async () => {
    const response = await getComments(new mongoose.Types.ObjectId());

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Review not found");
  });
});