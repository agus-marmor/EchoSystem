import mongoose from "mongoose";
import Review from "../models/review.js";
import ReviewLike from "../models/review-like.js";
import { guardAccountWrite } from "./account-write-guard.js";
export async function updateReviewLike({ reviewId, profileId, liked, userId }) {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // Coordinate with account deletion before taking the write lock on the review.
      await guardAccountWrite(userId, session);
      // Write to the parent so this transaction conflicts with review deletion.
      const parent = await Review.updateOne(
        { _id: reviewId },
        { $inc: { __v: 1 } },
        { session, timestamps: false }
      );

      if (parent.matchedCount === 0) {
        return null;
      }

      const filter = { reviewId, profileId };

      if (liked) {
        const existing = await ReviewLike.exists(filter).session(session);

        if (!existing) {
          await ReviewLike.create([filter], { session });
        }
      } else {
        await ReviewLike.deleteOne(filter, { session });
      }

      const count = await ReviewLike.countDocuments({ reviewId })
        .session(session);

      return { count, likedByMe: liked };
    });
  } finally {
    await session.endSession();
  }
}