import mongoose from "mongoose";

const reviewLikeSchema = new mongoose.Schema(
  {
    reviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Review",
      required: true,
      immutable: true,
    },
    profileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      immutable: true,
    },
  },
  {
    collection: "reviewLikes",
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    autoCreate: false,
    autoIndex: false,
  }
);

// A profile can like a given review once.
reviewLikeSchema.index(
  { reviewId: 1, profileId: 1 },
  { unique: true, name: "unique_review_profile_like" }
);

export default mongoose.model("ReviewLike", reviewLikeSchema);