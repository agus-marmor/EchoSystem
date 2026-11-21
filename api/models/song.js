import mongoose from "mongoose";

const providerId = () => ({
  type: String,
  required: true,
  trim: true,
  match: /^[0-9]+$/,
});

const webUrl = (required = false) => ({
  type: String,
  required,
  maxlength: 2048,
  validate: {
    validator(value) {
      if (value === undefined) return true;

      try {
        const url = new URL(value);

        return (
          ["http:", "https:"].includes(url.protocol) &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    },
    message: "Provide a valid HTTP or HTTPS URL without credentials.",
  },
});

const artistSchema = new mongoose.Schema(
  {
    providerArtistId: providerId(),
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
  },
  { _id: false }
);

const releaseSchema = new mongoose.Schema(
  {
    providerReleaseId: providerId(),
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    coverUrl: webUrl(),
  },
  { _id: false }
);

const songSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ["deezer"],
      required: true,
      immutable: true,
    },
    providerTrackId: {
      ...providerId(),
      immutable: true,
    },
    isrc: {
      type: String,
      trim: true,
      uppercase: true,
      match: /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    version: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    artist: {
      type: artistSchema,
      required: true,
    },
    release: {
      type: releaseSchema,
      required: true,
    },
    durationSeconds: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Duration must be a non-negative integer in seconds.",
      },
    },
    explicit: {
      type: Boolean,
      required: true,
    },
    externalUrl: webUrl(true),
    metadataFetchedAt: {
      type: Date,
      required: true,
    },
    genres: {
      type: [{ type: String, trim: true, lowercase: true, minlength: 1, maxlength: 50 }],
      default: undefined,
      validate: {
        validator: (values) => values.length <= 20 && new Set(values).size === values.length,
        message: "Provide up to 20 unique genres.",
      },
    },
    genreSource: { type: String, enum: ["musicbrainz"] },
    musicBrainzRecordingId: {
      type: String,
      match: /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,
    },
    genresFetchedAt: Date,
  },
  {
    collection: "songs",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  }
);

// A provider's track ID identifies one song document across review requests.
songSchema.index(
  { provider: 1, providerTrackId: 1 },
  { unique: true, name: "unique_provider_track" }
);

export default mongoose.model("Song", songSchema);
