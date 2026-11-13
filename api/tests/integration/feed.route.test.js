import { afterAll, beforeAll, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../app.js";
import Profile from "../../models/profile.js";
import Review from "../../models/review.js";
import Song from "../../models/song.js";

const profileId = new mongoose.Types.ObjectId();
const songId = new mongoose.Types.ObjectId();
const firstId = new mongoose.Types.ObjectId();
const secondId = new mongoose.Types.ObjectId();
const createdAt = new Date("9999-01-01T00:00:00Z");

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Profile.create({
    _id: profileId,
    userId: new mongoose.Types.ObjectId(),
    username: `feed_${profileId.toHexString().slice(-16)}`,
    displayName: "Feed author",
    bio: "Excluded from the feed",
  });
  await Song.create({
    _id: songId,
    provider: "deezer",
    providerTrackId: BigInt(`0x${songId.toHexString()}`).toString(),
    title: "Feed track",
    artist: { providerArtistId: "1", name: "Artist" },
    release: { providerReleaseId: "2", title: "Release" },
    durationSeconds: 180,
    explicit: false,
    externalUrl: "https://www.deezer.com/track/123",
    metadataFetchedAt: createdAt,
  });
  const review = { songId, rating: 4, text: "Great track.", createdAt, updatedAt: createdAt };
  await Review.collection.insertMany([
    { ...review, _id: firstId, profileId },
    { ...review, _id: secondId, profileId: null },
  ]);
});

afterAll(async () => {
  try {
    await Review.deleteMany({ _id: { $in: [firstId, secondId] } });
    await Profile.deleteOne({ _id: profileId });
    await Song.deleteOne({ _id: songId });
  } finally {
    await mongoose.disconnect();
  }
});

it("serves the public feed in stable order with pagination and public metadata", async () => {
  const first = await request(app).get("/api/feed?limit=1");
  expect(first.status).toBe(200);
  expect(first.body).toMatchObject({ page: 1, pageSize: 1, hasMore: true });
  expect(first.body.reviews).toHaveLength(1);
  expect(first.body.reviews[0]).toMatchObject({
    _id: secondId.toHexString(),
    author: null,
    song: { _id: songId.toHexString(), title: "Feed track", artist: { name: "Artist" } },
  });

  const second = await request(app).get("/api/feed?page=2&limit=1");
  expect(second.status).toBe(200);
  expect(second.body.reviews[0]._id).toBe(firstId.toHexString());
  expect(second.body.reviews[0].author).toMatchObject({ displayName: "Feed author" });
  expect(second.body.reviews[0].author).not.toHaveProperty("userId");
  expect(second.body.reviews[0].author).not.toHaveProperty("bio");
});

it.each(["page=0", "limit=26", "page=1&page=2", "songId=123"])(
  "rejects invalid feed queries (%s)",
  async (query) => {
    const response = await request(app).get(`/api/feed?${query}`);
    expect(response.status).toBe(400);
  }
);
