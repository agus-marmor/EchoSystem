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

vi.mock("../../auth.js", () => ({
  auth: {
    api: { getSession: vi.fn() },
  },
}));

import { auth } from "../../auth.js";

import reviewRouter from "../../routes/reviews.js";
import Song from "../../models/song.js";
import Profile from "../../models/profile.js";
import Review from "../../models/review.js";
import ReviewLike from "../../models/review-like.js";
import ReviewComment from "../../models/review-comment.js";

const models = [Song, Profile, Review, ReviewLike, ReviewComment];

const app = express();
app.use(express.json());
app.use("/api/reviews", reviewRouter);
app.use((error, _req, res, _next) => {
  res.status(500).json({ error: "Internal server error" });
});

let profileIds;
let reviewIds;
let profiles;
let songId;

function deleteReview(userId = profiles[0].userId, id = reviewIds[0]) {
  return request(app)
    .delete(`/api/reviews/${id}`)
    .set("x-test-user", userId.toString());
}

async function snapshot() {
  return {
    song: await Song.findById(songId).lean(),
    profiles: await Profile.find({
      _id: { $in: profileIds },
    }).sort({ _id: 1 }).lean(),
    reviews: await Review.find({
      _id: { $in: reviewIds },
    }).sort({ _id: 1 }).lean(),
    likes: await ReviewLike.find({
      reviewId: { $in: reviewIds },
    }).sort({ _id: 1 }).lean(),
    comments: await ReviewComment.find({
      reviewId: { $in: reviewIds },
    }).sort({ _id: 1 }).lean(),
  };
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

  for (const model of models) {
    await model.createCollection();
    await model.createIndexes();
  }
});

beforeEach(async () => {
  profileIds = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];

  reviewIds = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];

  songId = new mongoose.Types.ObjectId();

  profiles = await Profile.create(
    profileIds.map((_id) => ({
      _id,
      userId: new mongoose.Types.ObjectId(),
      username: `delete_${_id.toString().slice(-16)}`,
      displayName: "Review Author",
    }))
  );

  await Song.create({
    _id: songId,
    provider: "deezer",
    providerTrackId: BigInt(`0x${songId.toString()}`).toString(),
    title: "Deletion Test Song",
    artist: {
      providerArtistId: "101",
      name: "Test Artist",
    },
    release: {
      providerReleaseId: "202",
      title: "Test Release",
    },
    durationSeconds: 210,
    explicit: false,
    externalUrl: "https://www.deezer.com/track/12345",
    metadataFetchedAt: new Date(),
  });

  for (let index = 0; index < reviewIds.length; index++) {
    await Review.create({
      _id: reviewIds[index],
      profileId: profileIds[index],
      songId,
      rating: 4,
      text: `Review ${index + 1}`,
    });

    await ReviewLike.create({
      reviewId: reviewIds[index],
      profileId: profileIds[1 - index],
    });

    await ReviewComment.create({
      reviewId: reviewIds[index],
      profileId: profileIds[1 - index],
      text: "A comment.",
    });
  }
});

afterEach(async () => {
  vi.restoreAllMocks();

  await ReviewLike.deleteMany({
    reviewId: { $in: reviewIds },
  });
  await ReviewComment.deleteMany({
    reviewId: { $in: reviewIds },
  });
  await Review.deleteMany({
    _id: { $in: reviewIds },
  });
  await Profile.deleteMany({
    _id: { $in: profileIds },
  });
  await Song.deleteOne({ _id: songId });
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("DELETE /api/reviews/:reviewId", () => {
  it("requires authentication", async () => {
    const before = await snapshot();

    const response = await request(app)
      .delete(`/api/reviews/${reviewIds[0]}`);

    expect(response.status).toBe(401);
    expect(await snapshot()).toEqual(before);
  });

  it("rejects another user's deletion without changing records", async () => {
    const before = await snapshot();

    const response = await deleteReview(profiles[1].userId);

    expect(response.status).toBe(403);
    expect(await snapshot()).toEqual(before);
  });

  it("rejects malformed review IDs", async () => {
    const response = await deleteReview(
      profiles[0].userId,
      "invalid"
    );

    expect(response.status).toBe(400);
  });

  it("returns 404 for a missing review", async () => {
    const response = await deleteReview(
      profiles[0].userId,
      new mongoose.Types.ObjectId()
    );

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Review not found");
  });

  it("returns 404 when the user has no profile", async () => {
    const response = await deleteReview(
      new mongoose.Types.ObjectId()
    );

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Profile not found");
  });

  it("deletes the review and its interactions while preserving unrelated records", async () => {
    const before = await snapshot();

    const response = await deleteReview();

    expect(response.status).toBe(204);
    expect(response.text).toBe("");

    expect(await Review.findById(reviewIds[0])).toBeNull();
    expect(
      await ReviewLike.countDocuments({ reviewId: reviewIds[0] })
    ).toBe(0);
    expect(
      await ReviewComment.countDocuments({ reviewId: reviewIds[0] })
    ).toBe(0);

    const after = await snapshot();

    expect(after.song).toEqual(before.song);
    expect(after.profiles).toEqual(before.profiles);

    const belongsToOtherReview = (document) =>
      document.reviewId.equals(reviewIds[1]);

    expect(after.reviews).toEqual(
      before.reviews.filter((item) => item._id.equals(reviewIds[1]))
    );
    expect(after.likes).toEqual(
      before.likes.filter(belongsToOtherReview)
    );
    expect(after.comments).toEqual(
      before.comments.filter(belongsToOtherReview)
    );

    const repeated = await deleteReview();

    expect(repeated.status).toBe(404);
  });

  it("rolls back interaction deletion when deleting the review fails", async () => {
    const before = await snapshot();

    let transactionActive = false;
    let likesInsideTransaction;
    let commentsInsideTransaction;

    const deletion = vi
      .spyOn(Review, "deleteOne")
      .mockImplementationOnce(async (_filter, options) => {
        transactionActive = options.session.inTransaction();

        likesInsideTransaction = await ReviewLike.countDocuments({
          reviewId: reviewIds[0],
        }).session(options.session);

        commentsInsideTransaction = await ReviewComment.countDocuments({
          reviewId: reviewIds[0],
        }).session(options.session);

        throw new Error("Simulated review deletion failure");
      });

    const response = await deleteReview();

    expect(deletion).toHaveBeenCalledTimes(1);
    expect(transactionActive).toBe(true);
    expect(likesInsideTransaction).toBe(0);
    expect(commentsInsideTransaction).toBe(0);
    expect(response.status).toBe(500);
    expect(await snapshot()).toEqual(before);
  });
});

describe("Review like and unlike", () => {
  function likeReview(userId = profiles[0].userId, id = reviewIds[0]) {
    return request(app)
      .put(`/api/reviews/${id}/like`)
      .set("x-test-user", userId.toString());
  }

  it("adds a second profile's like and leaves the count unchanged on retry", async () => {
    const first = await likeReview();
    const repeated = await likeReview();

    expect(first.status).toBe(200);
    expect(first.body).toEqual({ count: 2, likedByMe: true });
    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual(first.body);

    expect(
      await ReviewLike.countDocuments({
        reviewId: reviewIds[0],
        profileId: profiles[0]._id,
      })
    ).toBe(1);
  });

  it("requires authentication", async () => {
    const response = await request(app)
      .put(`/api/reviews/${reviewIds[0]}/like`);

    expect(response.status).toBe(401);
  });

  it("returns 404 for a missing review", async () => {
    const response = await likeReview(
      profiles[0].userId,
      new mongoose.Types.ObjectId()
    );

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Review not found");
  });

  it("removes a like committed during an overlapping review deletion", async () => {
    const deleteOne = Review.deleteOne.bind(Review);
    let likeResponse;

    vi.spyOn(Review, "deleteOne").mockImplementationOnce(
      async (...args) => {
        // The deletion has already cleared interactions in its
        // transaction, but has not written to the parent review yet.
        likeResponse = await likeReview();
        return deleteOne(...args);
      }
    );

    const response = await deleteReview();

    expect(likeResponse?.status).toBe(200);
    expect(likeResponse.body).toEqual({ count: 2, likedByMe: true });
    expect(response.status).toBe(204);
    expect(await Review.findById(reviewIds[0])).toBeNull();
    expect(
      await ReviewLike.countDocuments({ reviewId: reviewIds[0] })
    ).toBe(0);
  });

  it("removes only the caller's like and succeeds when repeated", async () => {
    const liked = await likeReview();

    expect(liked.status).toBe(200);
    expect(liked.body).toEqual({ count: 2, likedByMe: true });

    const unlike = () =>
      request(app)
        .delete(`/api/reviews/${reviewIds[0]}/like`)
        .set("x-test-user", profiles[0].userId.toString());

    const first = await unlike();

    expect(first.status).toBe(200);
    expect(first.body).toEqual({ count: 1, likedByMe: false });

    const repeated = await unlike();

    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual(first.body);

    const remaining = await ReviewLike.find({
      reviewId: reviewIds[0],
    }).lean();

    expect(remaining.map((like) => like.profileId.toString())).toEqual([
      profiles[1]._id.toString(),
    ]);
  });
});

describe("GET /api/reviews/:reviewId/likes", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockReset().mockResolvedValue(null);
  });

  function getLikes(id = reviewIds[0]) {
    return request(app).get(`/api/reviews/${id}/likes`);
  }

  it("returns the count to signed-out visitors", async () => {
    const response = await getLikes();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ count: 1, likedByMe: false });
  });

  it.each([
    [0, false],
    [1, true],
  ])("reports whether profile %i liked the review", async (index, likedByMe) => {
    vi.mocked(auth.api.getSession).mockResolvedValue({
      user: { id: profiles[index].userId.toString() },
    });

    const response = await getLikes();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ count: 1, likedByMe });
  });

  it("returns zero for a review without likes", async () => {
    await ReviewLike.deleteMany({ reviewId: reviewIds[0] });

    const response = await getLikes();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ count: 0, likedByMe: false });
  });

  it("returns 400 for a malformed review ID", async () => {
    expect((await getLikes("invalid")).status).toBe(400);
  });

  it("returns 404 for a missing review", async () => {
    const response = await getLikes(new mongoose.Types.ObjectId());

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Review not found");
  });
});