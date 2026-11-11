import {
  beforeAll,
  afterAll,
  afterEach,
  describe,
  expect,
  it,
} from "vitest";
import mongoose from "mongoose";
import Review from "../../../models/review.js";
import ReviewLike from "../../../models/review-like.js";
import ReviewComment from "../../../models/review-comment.js";
import { validators } from "../../../database/validators.js";

const models = [Review, ReviewLike, ReviewComment];
const fixtureIds = [];

function fixture(fields) {
  const _id = new mongoose.Types.ObjectId();
  fixtureIds.push(_id);

  return {
    _id,
    ...fields,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function review(overrides = {}) {
  return fixture({
    profileId: new mongoose.Types.ObjectId(),
    songId: new mongoose.Types.ObjectId(),
    rating: 4.25,
    text: "My overall review.",
    annotations: [],
    ...overrides,
  });
}

const invalidReviews = [
  ["rating below minimum", { rating: 0.75 }],
  ["rating above maximum", { rating: 5.25 }],
  ["unsupported rating increment", { rating: 3.7 }],
  ["missing profile", { profileId: undefined }],
  ["missing song", { songId: undefined }],
  ["missing rating", { rating: undefined }],
  ["missing text", { text: undefined }],
  ["blank text", { text: "   " }],
  ["oversized text", { text: "x".repeat(5001) }],
  [
    "too many annotations",
    {
      annotations: Array.from({ length: 11 }, () => ({
        excerpt: "Passage",
        text: "Commentary",
      })),
    },
  ],
  [
    "blank excerpt",
    {
      annotations: [{ excerpt: "   ", text: "Commentary" }],
    },
  ],
  [
    "blank annotation commentary",
    {
      annotations: [{ excerpt: "Passage", text: "   " }],
    },
  ],
  [
    "oversized excerpt",
    {
      annotations: [
        { excerpt: "x".repeat(301), text: "Commentary" },
      ],
    },
  ],
  [
    "oversized annotation commentary",
    {
      annotations: [
        { excerpt: "Passage", text: "x".repeat(1001) },
      ],
    },
  ],
];

beforeAll(async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.MONGODB_URI !==
      "mongodb://mongo:27017/echosystem_test"
  ) {
    throw new Error("Review tests require the isolated test database.");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const db = mongoose.connection.db;

  for (const model of models) {
    const name = model.collection.collectionName;
    const existing = await db
      .listCollections({ name }, { nameOnly: true })
      .toArray();

    const options = {
      validator: validators[name],
      validationLevel: "strict",
      validationAction: "error",
    };

    if (existing.length === 0) {
      await db.createCollection(name, options);
    } else {
      await db.command({ collMod: name, ...options });
    }

    await model.createIndexes();
  }
});

afterEach(async () => {
  expect(mongoose.connection.name).toBe("echosystem_test");

  for (const model of models) {
    await model.collection.deleteMany({
      _id: { $in: fixtureIds },
    });
  }

  fixtureIds.length = 0;
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("Review model", () => {
  describe("Ratings", () => {
    it("persists every allowed quarter-star rating", async () => {
      for (let quarter = 4; quarter <= 20; quarter++) {
        const input = review({ rating: quarter / 4 });

        await Review.create(input);

        const saved = await Review.findById(input._id).lean();

        expect(saved.rating).toBe(quarter / 4);
      }
    });
  });

  describe("Lyric annotations", () => {
    it("supports reviews without annotations and with ten annotations", async () => {
      const plain = review();
      delete plain.annotations;

      const savedPlain = await Review.create(plain);

      expect(savedPlain.annotations).toHaveLength(0);

      const annotated = await Review.create(
        review({
          annotations: Array.from({ length: 10 }, () => ({
            excerpt: "A short selected passage",
            text: "My interpretation.",
          })),
        })
      );

      expect(annotated.annotations).toHaveLength(10);
      expect(annotated.annotations[0]._id).toBeUndefined();
    });
  });

  describe("Uniqueness", () => {
    it("rejects duplicate profile/song reviews", async () => {
      const first = review();

      await Review.create(first);

      await expect(
        Review.create(
          review({
            profileId: first.profileId,
            songId: first.songId,
          })
        )
      ).rejects.toMatchObject({ code: 11000 });
    });
  });

  describe("Mongoose and MongoDB validation", () => {
    it.each(invalidReviews)(
      "rejects %s",
      async (_description, overrides) => {
        const input = review(overrides);

        await expect(
          new Review(input).validate()
        ).rejects.toMatchObject({
          name: "ValidationError",
        });

        // Raw insertion deliberately bypasses Mongoose validation.
        const raw = { ...input };

        for (const key of Object.keys(raw)) {
          if (raw[key] === undefined) {
            delete raw[key];
          }
        }

        await expect(
          Review.collection.insertOne(raw)
        ).rejects.toMatchObject({ code: 121 });
      }
    );
  });
});

describe("Review like model", () => {
  describe("Persistence and uniqueness", () => {
    it("allows distinct profiles to like a review but rejects duplicate likes", async () => {
      const reviewId = new mongoose.Types.ObjectId();
      const profileId = new mongoose.Types.ObjectId();

      const first = fixture({ reviewId, profileId });
      delete first.updatedAt;

      const saved = await ReviewLike.create(first);

      expect(saved.createdAt).toBeInstanceOf(Date);
      expect(saved.updatedAt).toBeUndefined();

      const duplicate = fixture({ reviewId, profileId });
      delete duplicate.updatedAt;

      await expect(
        ReviewLike.create(duplicate)
      ).rejects.toMatchObject({ code: 11000 });

      const other = fixture({
        reviewId,
        profileId: new mongoose.Types.ObjectId(),
      });
      delete other.updatedAt;

      await ReviewLike.create(other);

      expect(
        await ReviewLike.countDocuments({ reviewId })
      ).toBe(2);
    });
  });

  describe("Mongoose and MongoDB validation", () => {
    it("rejects a like without a profile", async () => {
      const input = fixture({
        reviewId: new mongoose.Types.ObjectId(),
      });
      delete input.updatedAt;

      await expect(
        new ReviewLike(input).validate()
      ).rejects.toMatchObject({
        name: "ValidationError",
      });

      await expect(
        ReviewLike.collection.insertOne(input)
      ).rejects.toMatchObject({ code: 121 });
    });
  });
});

describe("Review comment model", () => {
  describe("Persistence", () => {
    it("persists timestamps and allows multiple comments by one profile", async () => {
      const reviewId = new mongoose.Types.ObjectId();
      const profileId = new mongoose.Types.ObjectId();

      const first = await ReviewComment.create(
        fixture({
          reviewId,
          profileId,
          text: "First comment.",
        })
      );

      await ReviewComment.create(
        fixture({
          reviewId,
          profileId,
          text: "Another comment.",
        })
      );

      expect(first.createdAt).toBeInstanceOf(Date);
      expect(first.updatedAt).toBeInstanceOf(Date);
      expect(
        await ReviewComment.countDocuments({ reviewId })
      ).toBe(2);
    });
  });

  describe("Mongoose and MongoDB validation", () => {
    it.each([
      ["blank comment", { text: "   " }],
      ["oversized comment", { text: "x".repeat(2001) }],
      ["missing review", { reviewId: undefined }],
      ["missing profile", { profileId: undefined }],
    ])("rejects %s", async (_description, overrides) => {
      const input = fixture({
        reviewId: new mongoose.Types.ObjectId(),
        profileId: new mongoose.Types.ObjectId(),
        text: "A comment.",
        ...overrides,
      });

      await expect(
        new ReviewComment(input).validate()
      ).rejects.toMatchObject({
        name: "ValidationError",
      });

      for (const key of Object.keys(input)) {
        if (input[key] === undefined) {
          delete input[key];
        }
      }

      await expect(
        ReviewComment.collection.insertOne(input)
      ).rejects.toMatchObject({ code: 121 });
    });
  });
});