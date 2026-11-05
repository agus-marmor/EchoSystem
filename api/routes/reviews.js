
import { Router } from "express";
import mongoose from "mongoose";

import Song from "../models/song.js";
import Review from "../models/review.js";
import Profile from "../models/profile.js";
import { requireSession } from "../middleware/require-session.js";
import { deezerService, DeezerError } from "../services/deezer.js";

const router = Router();

// Every review request must come from a logged-in user.
router.use(requireSession);


// POST /api/reviews
router.post("/", async (req, res, next) => {
  try {
    const body = req.body;

    // 1. Validate the request before writing to MongoDB.
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid request body" });
    }

    const allowedFields = ["provider", "trackId", "rating", "text", "annotations"];

    if (Object.keys(body).some((key) => !allowedFields.includes(key))) {
      return res.status(400).json({ error: "Unexpected review fields" });
    }

    const { provider, trackId, rating, text } = body;
    const annotations = body.annotations ?? [];

    if (provider !== "deezer") {
      return res.status(400).json({ error: "Unsupported music provider" });
    }

    if (typeof trackId !== "string" || !/^[1-9]\d*$/.test(trackId)) {
      return res.status(400).json({ error: "Invalid track ID" });
    }

    if (
      typeof rating !== "number" ||
      !Number.isFinite(rating) ||
      rating < 1 ||
      rating > 5 ||
      !Number.isInteger(rating * 4)
    ) {
      return res.status(400).json({
        error: "Rating must be 1-5 in quarter-star increments",
      });
    }

    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.trim().length > 5000
    ) {
      return res.status(400).json({
        error: "Review text must contain 1-5000 characters",
      });
    }

    if (
      !Array.isArray(annotations) ||
      annotations.length > 10 ||
      annotations.some(
        (a) =>
          !a ||
          typeof a !== "object" ||
          Array.isArray(a) ||
          Object.keys(a).some((key) => !["excerpt", "text"].includes(key)) ||
          typeof a.excerpt !== "string" ||
          !a.excerpt.trim() ||
          a.excerpt.trim().length > 300 ||
          typeof a.text !== "string" ||
          !a.text.trim() ||
          a.text.trim().length > 1000
      )
    ) {
      return res.status(400).json({ error: "Invalid annotations" });
    }

    const cleanAnnotations = annotations.map((a) => ({
      excerpt: a.excerpt.trim(),
      text: a.text.trim(),
    }));


    // 2. Find the current user's profile.
    const userId = new mongoose.Types.ObjectId(
      req.authSession.user.id
    );

    const profile = await Profile.findOne({ userId });

    if (!profile) {
      return res.status(404).json({
        error: "Profile not found",
      });
    }


    // 3. Validate the review against Mongoose rules.
    // This does not save anything yet.
    const reviewDraft = new Review({
      profileId: profile._id,
      songId: new mongoose.Types.ObjectId(), // temporary ID for validation
      rating,
      text: text.trim(),
      annotations: cleanAnnotations,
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

    // 4. Prepare the song lookup and review data.
    const filter = {
      provider,
      providerTrackId: trackId,
    };

    const reviewData = {
      profileId: profile._id,
      rating,
      text: text.trim(),
      annotations: cleanAnnotations,
    };

    let review;
    let metadata;

    // 5. Try to create the review, handling concurrent song creation.
    const MAX_ATTEMPTS = 3;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // Always check the database again on each attempt.
      const song = await Song.findOne(filter);

      if (song) {
        // Song already exists: only create the review.
        review = await Review.create({
          ...reviewData,
          songId: song._id,
        });

        break;
      }

      // Fetch and validate Deezer metadata only once.
      if (!metadata) {
        metadata = await deezerService.getTrack(trackId);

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
        await session.withTransaction(async () => {
          // Create or find the Song inside the transaction.
          const newSong = await Song.findOneAndUpdate(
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

          // Create the Review in the same transaction.
          const [createdReview] = await Review.create(
            [{
              ...reviewData,
              songId: newSong._id,
            }],
            { session }
          );

          review = createdReview;
        });

        // Transaction committed successfully.
        break;

      } catch (error) {
        const duplicateSong =
          error.code === 11000 &&
          error.keyPattern?.provider &&
          error.keyPattern?.providerTrackId;

        // Only retry when another request may have
        // created the same Song concurrently.
        if (!duplicateSong || attempt === MAX_ATTEMPTS - 1) {
          throw error;
        }

        // Short delay before checking for the Song again.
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

    // 7. Return the saved review.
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

    // Unexpected errors go to Express error handling.
    next(error);
  }
});

export default router;
