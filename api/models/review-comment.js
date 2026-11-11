import mongoose from "mongoose";

const reviewCommentSchema = new mongoose.Schema(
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
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
  },
  {
    collection: "reviewComments",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  }
);

// Match the comments endpoint's oldest-first ordering, including its _id tie-breaker.
reviewCommentSchema.index(
  { reviewId: 1, createdAt: 1, _id: 1 },
  { name: "review_comments_oldest" }
);

export default mongoose.model("ReviewComment", reviewCommentSchema);