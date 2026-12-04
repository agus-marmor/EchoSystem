
import { Router } from "express";
import mongoose from "mongoose";
import { validateReviewFields } from "../validation/review.js";
import Song from "../models/song.js";
import Review from "../models/review.js";
import Profile from "../models/profile.js";
import { requireSession } from "../middleware/require-session.js";
import { deezerService, DeezerError } from "../services/deezer.js";
import { getSongGenres } from "../services/song-genres.js";
import ReviewLike from "../models/review-like.js";
import ReviewComment from "../models/review-comment.js";
import { updateReviewLike } from "../services/review-likes.js";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import { createReviewComment } from "../services/review-comments.js";
import { AccountUnavailableError, guardAccountWrite } from "../services/account-write-guard.js";
const router = Router();



// POST /api/reviews
router.post("/", requireSession, async (req, res, next) => {
  try {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid request body" });
    }

    const allowedFields = ["provider", "trackId", "rating", "text"];

    if (Object.keys(body).some((key) => !allowedFields.includes(key))) {
      return res.status(400).json({ error: "Unexpected review fields" });
    }

    const { provider, trackId } = body;

    if (provider !== "deezer") {
      return res.status(400).json({
        error: "Unsupported music provider",
      });
    }

    if (typeof trackId !== "string" || !/^[1-9]\d*$/.test(trackId)) {
      return res.status(400).json({
        error: "Invalid track ID",
      });
    }

    const {
      provider: _provider,
      trackId: _trackId,
      ...reviewFields
    } = body;

    const validation = validateReviewFields(reviewFields);

    if (validation.error) {
      return res.status(400).json({
        error: validation.error,
      });
    }

    const { rating, text } = validation.value;

    // Auth user IDs identify profiles. Reviews store the profile's own _id.
    const userId = new mongoose.Types.ObjectId(
      req.authSession.user.id
    );

    const profile = await Profile.findOne({ userId });

    if (!profile) {
      return res.status(404).json({
        error: "Profile not found",
      });
    }


    // Validate the review before fetching track metadata or opening a transaction.
    // The real song ID is assigned when the review is saved.
    const reviewDraft = new Review({
      profileId: profile._id,
      songId: new mongoose.Types.ObjectId(), // temporary ID for validation
      rating,
      text: text.trim(),
    });

    try {
      await reviewDraft.validate();
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        return res.status(400).json({
          error: "Invalid review data",
        });
      }

      throw error;
    }

    const filter = {
      provider,
      providerTrackId: trackId,
    };

    const reviewData = {
      profileId: profile._id,
      rating,
      text: text.trim(),
    };

    let review;
    let metadata;

    // Retry if another request inserts the same provider track first.
    const MAX_ATTEMPTS = 3;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const song = await Song.findOne(filter);



      // Reuse fetched metadata across retries and keep network calls outside the transaction.
      if (!song && !metadata) {
        metadata = await deezerService.getTrack(trackId);
        Object.assign(metadata, await getSongGenres(metadata.isrc));

        const songDraft = new Song(metadata);

        try {
          await songDraft.validate();
        } catch (error) {
          if (error instanceof mongoose.Error.ValidationError) {
            throw new DeezerError(
              502,
              "DEEZER_BAD_RESPONSE",
              "Deezer returned invalid song metadata"
            );
          }

          throw error;
        }
      }

      const session = await mongoose.startSession();

      try {
        review = await session.withTransaction(async () => {
          // Use the same transaction for the account guard and review insert.
          await guardAccountWrite(userId, session);

          const savedSong = song ?? await Song.findOneAndUpdate(
            filter,
            { $setOnInsert: metadata },
            {
              upsert: true,
              returnDocument: "after",
              runValidators: true,
              setDefaultsOnInsert: true,
              session,
            }
          );

          const [createdReview] = await Review.create(
            [{ ...reviewData, songId: savedSong._id }],
            { session }
          );

          return createdReview;
        });
        break;

      } catch (error) {
        const duplicateSong =
          error.code === 11000 &&
          error.keyPattern?.provider &&
          error.keyPattern?.providerTrackId;
        // The account may have disappeared after the request authenticated.
        if (error instanceof AccountUnavailableError) {
          return res.status(401).json({ error: "Unauthorized" });
        }
        if (!duplicateSong || attempt === MAX_ATTEMPTS - 1) {
          throw error;
        }

        await new Promise((resolve) =>
          setTimeout(resolve, 50 * (attempt + 1))
        );

      } finally {
        await session.endSession();
      }
    }

    // If repeated concurrency conflicts prevented completion,
    // return an error rather than reporting success.
    if (!review) {
      return res.status(503).json({
        error: "Review could not be created. Please try again.",
      });
    }

    return res.status(201).json({
      message: "Review created successfully",
      review,
    });

  } catch (error) {
    // The user may already have reviewed this song.
    // The review model has a unique profileId + songId index.
    if (
      error.code === 11000 &&
      error.keyPattern?.profileId &&
      error.keyPattern?.songId
    ) {
      return res.status(409).json({
        error: "You have already reviewed this song",
      });
    }

    // Handle Deezer errors.
    if (error instanceof DeezerError) {
      if (error.code === "DEEZER_RATE_LIMITED") {
        res.set("Retry-After", "5");
      }

      return res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    next(error);
  }
});

// GET /api/reviews/:reviewId
router.get("/:reviewId", async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({
        error: "Invalid review ID",
      });
    }

    const review = await Review.findById(reviewId)
      .select(
        "_id profileId songId rating text createdAt updatedAt"
      )
      .lean();

    if (!review) {
      return res.status(404).json({
        error: "Review not found",
      });
    }

    const author = review.profileId
      ? await Profile.findById(review.profileId)
        .select("_id username displayName avatarUrl")
        .lean()
      : null;

    return res.status(200).json({
      review: {
        ...review,
        author,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/reviews?songId=...&page=1&limit=10
// GET /api/reviews?profileId=...&page=1&limit=10
router.get("/", async (req, res, next) => {
  try {
    const allowedQueryFields = ["songId", "profileId", "page", "limit", "provider", "trackId"];

    if (
      Object.keys(req.query).some(
        (key) => !allowedQueryFields.includes(key)
      )
    ) {
      return res.status(400).json({
        error: "Unexpected query parameters",
      });
    }

    const { songId, profileId, provider, trackId } = req.query;
    const byProviderTrack = provider !== undefined || trackId !== undefined;

    const filterCount = [songId !== undefined, profileId !== undefined, byProviderTrack]
      .filter(Boolean).length;

    if (filterCount !== 1) {
      return res.status(400).json({
        error: "Provide exactly one of songId, profileId, or provider and trackId",
      });
    }

    const field = profileId !== undefined ? "profileId" : "songId";
    const id = req.query[field];

    if (byProviderTrack) {
      if (
        provider !== "deezer" ||
        typeof trackId !== "string" ||
        !/^[1-9]\d*$/.test(trackId)
      ) {
        return res.status(400).json({
          error: "Provide provider=deezer and a valid trackId",
        });
      }
    } else if (typeof id !== "string" || !/^[a-fA-F0-9]{24}$/.test(id)) {
      return res.status(400).json({
        error: `Invalid ${field}`,
      });
    }

    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "10";

    if (
      typeof pageValue !== "string" ||
      typeof limitValue !== "string" ||
      !/^[1-9]\d*$/.test(pageValue) ||
      !/^[1-9]\d*$/.test(limitValue)
    ) {
      return res.status(400).json({
        error: "Invalid pagination",
      });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (
      !Number.isSafeInteger(page) ||
      page > 1000 ||
      !Number.isSafeInteger(limit) ||
      limit > 25
    ) {
      return res.status(400).json({
        error: "Page must be 1-1000 and limit must be 1-25",
      });
    }

    let reviewTargetId;
    // If filtering by provider and track ID, find the corresponding song first.
    if (byProviderTrack) {
      const song = await Song.findOne({
        provider,
        providerTrackId: trackId,
      }).select("_id").lean();

      if (!song) {
        return res.status(200).json({
          reviews: [],
          page,
          pageSize: limit,
          total: 0,
          hasMore: false,
        });
      }

      reviewTargetId = song._id;
    } else {
      reviewTargetId = new mongoose.Types.ObjectId(id);
    }

    const filter = { [field]: reviewTargetId };

    // The _id sort breaks timestamp ties and matches the listing indexes.
    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .select(
          "_id profileId songId rating text createdAt updatedAt"
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);

    // Fetch public author fields in one query for this page.
    const authorIds = [
      ...new Set(
        reviews
          .filter((review) => review.profileId != null)
          .map((review) => review.profileId.toString())
      ),
    ];

    const authors = await Profile.find({
      _id: { $in: authorIds },
    })
      .select("_id username displayName avatarUrl")
      .lean();

    const authorsById = new Map(
      authors.map((author) => [author._id.toString(), author])
    );

    // get song details so they show up in the review cards
    const songs = await Song.find({
      _id: { $in: reviews.map((review) => review.songId) },
    })
      .select("_id provider providerTrackId title artist.name release.title release.coverUrl externalUrl genres")
      .lean();

    const songsById = new Map(songs.map((song) => [song._id.toString(), song]));

    return res.status(200).json({
      reviews: reviews.map((review) => ({
        ...review,
        author: authorsById.get(review.profileId?.toString()) ?? null,
        song: songsById.get(review.songId.toString()) ?? null,
      })),
      page,
      pageSize: limit,
      total,
      hasMore: page * limit < total,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/reviews/:reviewId
router.patch("/:reviewId", requireSession, async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({
        error: "Invalid review ID",
      });
    }

    const validation = validateReviewFields(req.body, {
      partial: true,
    });

    if (validation.error) {
      return res.status(400).json({
        error: validation.error,
      });
    }

    const profile = await Profile.findOne({
      userId: req.authSession.user.id,
    })
      .select("_id")
      .lean();

    if (!profile) {
      return res.status(404).json({
        error: "Profile not found",
      });
    }

    const existing = await Review.findById(reviewId)
      .select("profileId")
      .lean();

    if (!existing) {
      return res.status(404).json({
        error: "Review not found",
      });
    }

    if (!existing.profileId?.equals(profile._id)) {
      return res.status(403).json({
        error: "You can only edit your own reviews",
      });
    }

    const review = await Review.findOneAndUpdate(
      {
        _id: reviewId,
        profileId: profile._id,
      },
      { $set: validation.value },
      {
        returnDocument: "after",
        runValidators: true,
      }
    )
      .select(
        "_id profileId songId rating text createdAt updatedAt"
      )
      .lean();

    if (!review) {
      return res.status(404).json({
        error: "Review not found",
      });
    }

    return res.status(200).json({ review });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({
        error: "Invalid review data",
      });
    }

    next(error);
  }
});

// DELETE /api/reviews/:reviewId
router.delete("/:reviewId", requireSession, async (req, res, next) => {
  let session;

  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({
        error: "Invalid review ID",
      });
    }

    const profile = await Profile.findOne({
      userId: req.authSession.user.id,
    })
      .select("_id")
      .lean();

    if (!profile) {
      return res.status(404).json({
        error: "Profile not found",
      });
    }

    session = await mongoose.startSession();

    const outcome = await session.withTransaction(async () => {
      const review = await Review.findById(reviewId)
        .select("profileId")
        .session(session)
        .lean();

      if (!review) {
        return "missing";
      }

      if (!review.profileId?.equals(profile._id)) {
        return "forbidden";
      }

      // Delete children and their parent together so a failure rolls back the entire removal.
      await ReviewLike.deleteMany(
        { reviewId: review._id },
        { session }
      );

      await ReviewComment.deleteMany(
        { reviewId: review._id },
        { session }
      );

      const result = await Review.deleteOne(
        {
          _id: review._id,
          profileId: profile._id,
        },
        { session }
      );

      if (result.deletedCount !== 1) {
        throw new Error("Review deletion did not complete");
      }

      return "deleted";
    });

    if (outcome === "missing") {
      return res.status(404).json({
        error: "Review not found",
      });
    }

    if (outcome === "forbidden") {
      return res.status(403).json({
        error: "You can only delete your own reviews",
      });
    }

    if (outcome !== "deleted") {
      throw new Error("Unexpected review deletion outcome");
    }

    return res.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

async function setReviewLike(req, res, next, liked) {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({ error: "Invalid review ID" });
    }

    const { body } = req;

    if (
      body !== undefined &&
      (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length > 0
      )
    ) {
      return res.status(400).json({
        error: "This endpoint does not accept request fields",
      });
    }

    const profile = await Profile.findOne({
      userId: req.authSession.user.id,
    })
      .select("_id")
      .lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const result = await updateReviewLike({
      userId: req.authSession.user.id,
      reviewId: new mongoose.Types.ObjectId(reviewId),
      profileId: profile._id,
      liked,
    });

    if (result === null) {
      return res.status(404).json({ error: "Review not found" });
    }

    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof AccountUnavailableError) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next(error);
  }
}
// PUT /api/reviews/:reviewId/like
router.put("/:reviewId/like", requireSession, (req, res, next) =>
  setReviewLike(req, res, next, true)
);
// DELETE /api/reviews/:reviewId/like
router.delete("/:reviewId/like", requireSession, (req, res, next) =>
  setReviewLike(req, res, next, false)
);
// GET /api/reviews/:reviewId/likes
router.get("/:reviewId/likes", async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({ error: "Invalid review ID" });
    }

    const review = await Review.exists({ _id: reviewId });

    if (!review) {
      return res.status(404).json({ error: "Review not found" });
    }

    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    const profile = session
      ? await Profile.findOne({ userId: session.user.id }).select("_id").lean()
      : null;

    // Compute the total and the caller's like status from the same aggregation.
    const [summary] = await ReviewLike.aggregate([
      { $match: { reviewId: review._id } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          likedByMe: {
            $max: { $eq: ["$profileId", profile?._id ?? null] },
          },
        },
      },
    ]);

    return res.status(200).json({
      count: summary?.count ?? 0,
      likedByMe: summary?.likedByMe ?? false,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/:reviewId/comments", async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({ error: "Invalid review ID" });
    }

    const { page: rawPage = "1", limit: rawLimit = "10" } = req.query;

    if (
      Object.keys(req.query).some((key) => key !== "page" && key !== "limit") ||
      typeof rawPage !== "string" ||
      typeof rawLimit !== "string" ||
      !/^[1-9]\d*$/.test(rawPage) ||
      !/^[1-9]\d*$/.test(rawLimit)
    ) {
      return res.status(400).json({ error: "Invalid pagination parameters" });
    }

    const page = Number(rawPage);
    const pageSize = Number(rawLimit);

    if (page > 1000 || pageSize > 25) {
      return res.status(400).json({
        error: "Page must be 1-1000 and limit must be 1-25",
      });
    }

    const review = await Review.exists({ _id: reviewId });

    if (!review) {
      return res.status(404).json({ error: "Review not found" });
    }

    const filter = { reviewId: review._id };
    const [comments, total] = await Promise.all([
      ReviewComment.find(filter)
        .select("_id reviewId profileId text createdAt updatedAt")
        .sort({ createdAt: 1, _id: 1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      ReviewComment.countDocuments(filter),
    ]);

    const authorIds = [...new Set(
      comments.map((comment) => comment.profileId.toString())
    )];

    const authors = await Profile.find({ _id: { $in: authorIds } })
      .select("_id username displayName avatarUrl")
      .lean();

    const authorsById = new Map(
      authors.map((author) => [author._id.toString(), author])
    );

    return res.status(200).json({
      comments: comments.map((comment) => ({
        ...comment,
        author: authorsById.get(comment.profileId.toString()) ?? null,
      })),
      page,
      pageSize,
      total,
      hasMore: page * pageSize < total,
    });
  } catch (error) {
    next(error);
  }
});

function getCommentText(body) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "text") ||
    typeof body.text !== "string"
  ) {
    return null;
  }

  const text = body.text.trim();
  return text.length >= 1 && text.length <= 2000 ? text : null;
}

router.post("/:reviewId/comments", requireSession, async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(reviewId)) {
      return res.status(400).json({ error: "Invalid review ID" });
    }

    const text = getCommentText(req.body);

    if (text === null) {
      return res.status(400).json({
        error: "Provide only comment text with 1–2000 characters",
      });
    }

    const profile = await Profile.findOne({ userId: req.authSession.user.id })
      .select("_id username displayName avatarUrl")
      .lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const comment = await createReviewComment({
      userId: req.authSession.user.id,
      reviewId: new mongoose.Types.ObjectId(reviewId),
      profileId: profile._id,
      text,
    });

    if (!comment) {
      return res.status(404).json({ error: "Review not found" });
    }

    return res.status(201).json({
      comment: { ...comment, author: profile },
    });
  } catch (error) {
    if (error instanceof AccountUnavailableError) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next(error);
  }
});

async function changeReviewComment(req, res, next) {
  try {
    const { reviewId, commentId } = req.params;
    const objectIdPattern = /^[a-fA-F0-9]{24}$/;

    if (!objectIdPattern.test(reviewId) || !objectIdPattern.test(commentId)) {
      return res.status(400).json({ error: "Invalid review or comment ID" });
    }

    const isEdit = req.method === "PATCH";
    const text = isEdit ? getCommentText(req.body) : null;

    if (isEdit && text === null) {
      return res.status(400).json({
        error: "Provide only comment text with 1–2000 characters",
      });
    }

    const profile = await Profile.findOne({
      userId: req.authSession.user.id,
    })
      .select("_id username displayName avatarUrl")
      .lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    if (!(await Review.exists({ _id: reviewId }))) {
      return res.status(404).json({ error: "Review not found" });
    }

    const target = { _id: commentId, reviewId };
    const ownedTarget = { ...target, profileId: profile._id };

    if (isEdit) {
      const comment = await ReviewComment.findOneAndUpdate(
        ownedTarget,
        { $set: { text } },
        { returnDocument: "after", runValidators: true }
      )
        .select("_id reviewId profileId text createdAt updatedAt")
        .lean();

      if (comment) {
        return res.status(200).json({
          comment: { ...comment, author: profile },
        });
      }
    } else {
      const result = await ReviewComment.deleteOne(ownedTarget);

      if (result.deletedCount === 1) {
        return res.status(204).end();
      }
    }

    if (await ReviewComment.exists(target)) {
      return res.status(403).json({
        error: "You can only modify your own comments",
      });
    }

    return res.status(404).json({ error: "Comment not found" });
  } catch (error) {
    next(error);
  }
}

router.patch(
  "/:reviewId/comments/:commentId",
  requireSession,
  changeReviewComment
);

router.delete(
  "/:reviewId/comments/:commentId",
  requireSession,
  changeReviewComment
);



export default router;
