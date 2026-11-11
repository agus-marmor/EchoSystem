import mongoose from "mongoose";

const annotationSchema = new mongoose.Schema(
    {
        excerpt: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 300,
        },
        text: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 1000,
        },
    },
    { _id: false }
);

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
        annotations: {
            type: [annotationSchema],
            default: [],
            validate: {
                validator: (annotations) =>
                    Array.isArray(annotations) && annotations.length <= 10,
                message: "A review can contain up to 10 lyric annotations.",
            },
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

export default mongoose.model("Review", reviewSchema);