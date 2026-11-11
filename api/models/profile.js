import mongoose from "mongoose";

const profileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
    username: {
      type: String,
      required: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_]+$/,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    bio: {
      type: String,
      maxlength: 500,
    },
    avatarUrl: {
      type: String,
      maxlength: 2048,
    },
    favoriteGenres: {
      type: [String],
      default: undefined,
      validate: {
        validator: (genres) =>
          genres === undefined ||
          (
            genres.length <= 10 &&
            new Set(genres).size === genres.length &&
            genres.every(
              (genre) => genre.length >= 1 && genre.length <= 50
            )
          ),
        message: "Provide up to 10 distinct genres, each 1-50 characters.",
      },
    },
  },
  {
    collection: "profiles",
    timestamps: true,
    autoIndex: false,
    autoCreate: false,
  }
);

// Unique indexes keep usernames distinct and limit each auth user to one profile.
profileSchema.index(
  { username: 1 },
  { unique: true, name: "unique_username" }
);

profileSchema.index(
  { userId: 1 },
  { unique: true, name: "unique_user_profile" }
);

export default mongoose.model("Profile", profileSchema);