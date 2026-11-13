import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
    {
        profileId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            required: true,
            immutable: true,
        },
        songId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Song",
            required: true,
            immutable: true,
        },
        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5,
            validate: {
                validator: (value) =>
                    Number.isFinite(value) && Number.isInteger(value * 4),
                message: "Rating must use quarter-star increments from 1 to 5.",
            },
        },
        text: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 5000,
        },
    },
    {
        collection: "reviews",
        timestamps: true,
        autoCreate: false,
        autoIndex: false,
    }
);
// Index to enforce one review per profile per song, but only for reviews that have a valid profileId (i.e., not deleted).
reviewSchema.index(
  { profileId: 1, songId: 1 },
  {
    unique: true,
    name: "unique_active_profile_song_review",
    partialFilterExpression: { profileId: { $type: "objectId" } },
  }
);

reviewSchema.index(
    { songId: 1, createdAt: -1, _id: -1 },
    { name: "song_reviews_newest" }
);

reviewSchema.index(
    { profileId: 1, createdAt: -1, _id: -1 },
    { name: "profile_reviews_newest" }
);

reviewSchema.index(
  { createdAt: -1, _id: -1 },
  { name: "community_feed_newest" }
);

export default mongoose.model("Review", reviewSchema);