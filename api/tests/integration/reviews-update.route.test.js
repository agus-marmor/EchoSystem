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

vi.mock("../../middleware/require-session.js", () => ({
  requireSession(req, res, next) {
    const userId = req.headers["x-test-user"];

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    req.authSession = { user: { id: userId } };
    next();
  },
}));

import reviewRouter from "../../routes/reviews.js";
import Review from "../../models/review.js";
import Profile from "../../models/profile.js";

const app = express();
app.use(express.json());
app.use("/api/reviews", reviewRouter);
app.use((error, _req, res, _next) => {
  res.status(500).json({ error: "Internal server error" });
});

let profiles;
let review;
let profileIds;
let reviewId;

function update(body, userId = profiles[0].userId, id = reviewId) {
  return request(app)
    .patch(`/api/reviews/${id}`)
    .set("x-test-user", userId.toString())
    .send(body);
}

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
  await Profile.createIndexes();
  await Review.createIndexes();
});

beforeEach(async () => {
  profileIds = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];
  reviewId = new mongoose.Types.ObjectId();

  profiles = await Profile.create(
    profileIds.map((_id) => ({
      _id,
      userId: new mongoose.Types.ObjectId(),
      username: `editor_${_id.toString().slice(-16)}`,
      displayName: "Review Editor",
    }))
  );

  review = await Review.create({
    _id: reviewId,
    profileId: profiles[0]._id,
    songId: new mongoose.Types.ObjectId(),
    rating: 4,
    text: "Original review.",
    annotations: [
      { excerpt: "Original passage", text: "Original commentary." },
    ],
  });
});

afterEach(async () => {
  await Review.deleteOne({ _id: reviewId });
  await Profile.deleteMany({ _id: { $in: profileIds } });
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("PATCH /api/reviews/:reviewId", () => {
  describe("Authentication and ownership", () => {
    it("requires authentication", async () => {
      const response = await request(app)
        .patch(`/api/reviews/${reviewId}`)
        .send({ text: "Updated." });

      expect(response.status).toBe(401);
    });

    it("rejects another user's update without changing the review", async () => {
      const before = await Review.findById(reviewId).lean();

      const response = await update(
        { text: "Unauthorized change." },
        profiles[1].userId
      );

      expect(response.status).toBe(403);
      expect(await Review.findById(reviewId).lean()).toEqual(before);
    });

    it("returns 404 when the authenticated user has no profile", async () => {
      const response = await update(
        { text: "Updated." },
        new mongoose.Types.ObjectId()
      );

      expect(response.status).toBe(404);
      expect(response.body.error).toBe("Profile not found");
    });
  });

  describe("Updates", () => {
    it("updates and trims editable fields while preserving references", async () => {
      const response = await update({
        rating: 4.75,
        text: "  Updated review.  ",
        annotations: [
          { excerpt: "  New passage  ", text: "  New commentary.  " },
        ],
      });

      expect(response.status).toBe(200);
      expect(response.body.review).toMatchObject({
        _id: reviewId.toString(),
        profileId: profiles[0]._id.toString(),
        songId: review.songId.toString(),
        rating: 4.75,
        text: "Updated review.",
        annotations: [
          { excerpt: "New passage", text: "New commentary." },
        ],
        createdAt: review.createdAt.toISOString(),
      });

      expect(response.body.review).not.toHaveProperty("__v");

      const saved = await Review.findById(reviewId).lean();

      expect(saved.rating).toBe(4.75);
      expect(saved.text).toBe("Updated review.");
      expect(saved.annotations).toEqual([
        { excerpt: "New passage", text: "New commentary." },
      ]);
      expect(saved.updatedAt.getTime()).toBeGreaterThanOrEqual(
        review.updatedAt.getTime()
      );
    });

    it("preserves omitted fields during a partial update", async () => {
      const response = await update({ rating: 3.25 });

      expect(response.status).toBe(200);

      const saved = await Review.findById(reviewId).lean();

      expect(saved.rating).toBe(3.25);
      expect(saved.text).toBe(review.text);
      expect(saved.annotations).toEqual(
        review.annotations.map((annotation) => annotation.toObject())
      );
    });

    it("clears annotations with an empty array", async () => {
      const response = await update({ annotations: [] });

      expect(response.status).toBe(200);
      expect(response.body.review.annotations).toEqual([]);
      expect(
        (await Review.findById(reviewId).lean()).annotations
      ).toEqual([]);
    });
  });

  describe("Validation", () => {
    it.each([
      ["empty update", {}],
      ["rating below minimum", { rating: 0.75 }],
      ["rating above maximum", { rating: 5.25 }],
      ["invalid rating increment", { rating: 3.7 }],
      ["string rating", { rating: "4" }],
      ["blank text", { text: "   " }],
      ["oversized text", { text: "x".repeat(5001) }],
      ["null annotations", { annotations: null }],
      [
        "blank excerpt",
        { annotations: [{ excerpt: " ", text: "Commentary" }] },
      ],
      [
        "too many annotations",
        {
          annotations: Array.from({ length: 11 }, () => ({
            excerpt: "Passage",
            text: "Commentary",
          })),
        },
      ],
      ["profile ownership change", { profileId: "000000000000000000000999" }],
      ["song reference change", { songId: "000000000000000000000999" }],
      ["internal ID change", { _id: "000000000000000000000999" }],
      ["timestamp change", { createdAt: "2026-01-01T00:00:00.000Z" }],
      ["unknown field", { unexpected: true }],
    ])("rejects %s without modifying the review", async (_label, body) => {
      const before = await Review.findById(reviewId).lean();

      const response = await update(body);

      expect(response.status).toBe(400);
      expect(await Review.findById(reviewId).lean()).toEqual(before);
    });

    it("rejects malformed review IDs", async () => {
      const response = await update(
        { text: "Updated." },
        profiles[0].userId,
        "invalid"
      );

      expect(response.status).toBe(400);
    });

    it("returns 404 for a missing review", async () => {
      const response = await update(
        { text: "Updated." },
        profiles[0].userId,
        new mongoose.Types.ObjectId()
      );

      expect(response.status).toBe(404);
      expect(response.body.error).toBe("Review not found");
    });
  });
});