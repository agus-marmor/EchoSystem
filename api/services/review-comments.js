import mongoose from "mongoose";
import Review from "../models/review.js";
import ReviewComment from "../models/review-comment.js";

export async function createReviewComment({ reviewId, profileId, text }) {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // Write to the review so concurrent deletion conflicts and retries.
      const parent = await Review.updateOne(
        { _id: reviewId },
        { $inc: { __v: 1 } },
        { session, timestamps: false }
      );

      if (parent.matchedCount === 0) {
        return null;
      }

      const [comment] = await ReviewComment.create(
        [{ reviewId, profileId, text }],
        { session }
      );

      return {
        _id: comment._id,
        reviewId: comment.reviewId,
        profileId: comment.profileId,
        text: comment.text,
        createdAt: comment.createdAt,
        updatedAt: comment.updatedAt,
      };
    });
  } finally {
    await session.endSession();
  }
}