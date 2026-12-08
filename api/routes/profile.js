import { Router } from "express";
import mongoose from "mongoose";
import Profile from "../models/profile.js";
import { requireSession } from "../middleware/require-session.js";
import { AccountUnavailableError, guardAccountWrite } from "../services/account-write-guard.js";
const router = Router();

router.use(requireSession);

router.get("/me", async (req, res, next) => { // GET /api/profile/me (Get the current user's profile)
  try {
    const userId = new mongoose.Types.ObjectId(req.authSession.user.id);
    const profile = await Profile.findOne({ userId }).lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not created yet" });
    }

    return res.json({ profile });
  } catch (error) {
    next(error);
  }
});

router.patch("/me", async (req, res, next) => { // PATCH /api/profile/me (Update the current user's profile)
  try {
    if (!req.authSession.user.emailVerified) {
      return res.status(403).json({
        error: "Verify your email before updating your profile",
      });
    }

    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid profile updated" });
    }

    // Allow only public profile fields. Ownership and internal IDs come from the server.
    const allowedFields = [
      "username",
      "displayName",
      "bio",
      "avatarUrl",
      "favoriteGenres",
    ];
    const fields = Object.keys(body);

    if (
      fields.length === 0 ||
      fields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        error: "Only username, displayName, bio, avatarUrl, and favoriteGenres can be updated",
      });
    }

    const updates = {};

    if (Object.hasOwn(body, "username")) {
      if (typeof body.username !== "string") {
        return res.status(400).json({
          error: "username must be a string",
        });
      }

      updates.username = body.username.trim().toLowerCase();

      if (!/^[a-z0-9_]{3,30}$/.test(updates.username)) {
        return res.status(400).json({
          error: "Username must contain 3-30 lowercase letters, numbers, or underscores",
        });
      }
    }

    if (Object.hasOwn(body, "displayName")) {
      if (typeof body.displayName !== "string") {
        return res.status(400).json({
          error: "displayName must be a string",
        });
      }

      updates.displayName = body.displayName.trim();

      if (
        updates.displayName.length < 1 ||
        updates.displayName.length > 80
      ) {
        return res.status(400).json({
          error: "Display name must contain 1-80 characters",
        });
      }
    }

    if (Object.hasOwn(body, "bio")) {
      if (typeof body.bio !== "string" || body.bio.length > 500) {
        return res.status(400).json({
          error: "bio must be a string of at most 500 characters",
        });
      }

      updates.bio = body.bio.trim();
    }

    if (Object.hasOwn(body, "avatarUrl")) {
      if (typeof body.avatarUrl !== "string") {
        return res.status(400).json({
          error: "avatarUrl must be a string",
        });
      }

      const avatarUrl = body.avatarUrl.trim();

      if (avatarUrl.length > 2048) {
        return res.status(400).json({
          error: "avatarUrl must contain at most 2048 characters",
        });
      }

      if (avatarUrl !== "") {
        let parsed;

        try {
          parsed = new URL(avatarUrl);
        } catch {
          return res.status(400).json({
            error: "avatarUrl must be a valid HTTP or HTTPS URL",
          });
        }

        if (
          !["http:", "https:"].includes(parsed.protocol) ||
          parsed.username ||
          parsed.password
        ) {
          return res.status(400).json({
            error: "avatarUrl must be an HTTP or HTTPS URL without credentials",
          });
        }
      }

      updates.avatarUrl = avatarUrl;
    }

    if (Object.hasOwn(body, "favoriteGenres")) {
      if (
        !Array.isArray(body.favoriteGenres) ||
        body.favoriteGenres.length > 10 ||
        body.favoriteGenres.some((genre) => typeof genre !== "string")
      ) {
        return res.status(400).json({
          error: "favoriteGenres must contain at most 10 strings",
        });
      }

      const genres = body.favoriteGenres.map((genre) => genre.trim());

      if (
        genres.some((genre) => genre.length < 1 || genre.length > 50) ||
        new Set(genres.map((genre) => genre.toLowerCase())).size !== genres.length
      ) {
        return res.status(400).json({
          error: "Provide distinct genres, each containing 1-50 characters",
        });
      }

      updates.favoriteGenres = genres;
    }

    const profile = await Profile.findOneAndUpdate(
      {
        userId: new mongoose.Types.ObjectId(req.authSession.user.id),
      },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({ profile });


  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "Username is already taken" });
    }
    next(error);
  }
});

router.post("/", async (req, res, next) => { // POST /api/profile (Create a new profile for the current user)
  try {
    const { username, displayName } = req.body ?? {};

    if (
      typeof username !== "string" ||
      typeof displayName !== "string"
    ) {
      return res.status(400).json({
        error: "username and displayName must be strings",
      });
    }

    const normalizedUsername = username.trim().toLowerCase(); // Normalize username to lowercase and trim whitespace
    const normalizedDisplayName = displayName.trim(); // Trim whitespace from display name

    if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) { // Validate username format
      return res.status(400).json({
        error: "Username must contain 3-30 lowercase letters, numbers, or underscores",
      });
    }

    if (
      normalizedDisplayName.length < 1 ||
      normalizedDisplayName.length > 80
    ) {
      return res.status(400).json({
        error: "Display name must contain 1-80 characters",
      });
    }

    if (!req.authSession.user.emailVerified) {
      return res.status(403).json({
        error: "Verify your email before creating a profile",
      });
    }

    const userId = new mongoose.Types.ObjectId(req.authSession.user.id);
    const session = await mongoose.startSession();

    try {
      const profile = await session.withTransaction(async () => {
        await guardAccountWrite(userId, session);

        const [createdProfile] = await Profile.create(
          [{
            userId,
            username: normalizedUsername,
            displayName: normalizedDisplayName,
          }],
          { session }
        );

        return createdProfile;
      });

      return res.status(201).json({ profile });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (error instanceof AccountUnavailableError) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (error.code === 11000) {
      const usernameConflict =
        error.keyPattern?.username ||
        error.keyValue?.username !== undefined;

      return res.status(409).json({
        error: usernameConflict
          ? "Username is already taken"
          : "A profile already exists for this user",
      });
    }

    next(error);
  }
});

// search by username or display name without exposing account info
router.get("/search", async (req, res, next) => {
  try {
    const q = req.query.q;
    if (typeof q !== "string" || q.trim().length < 2 || q.trim().length > 50) {
      return res.status(400).json({ error: "Provide a search from 2 to 50 characters" });
    }

    // escape special characters before searching
    const term = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const normalizedQuery = q.trim().toLowerCase();

    const profiles = await Profile.aggregate([
      // Step 1: Find all matching profiles
      {
        $match: {
          $or: [
            { username: { $regex: term, $options: "i" } },
            { displayName: { $regex: term, $options: "i" } },
          ],
        },
      },

      // Step 2: Assign a relevance score to each profile
      {
        $addFields: {
          relevance: {
            $switch: {
              branches: [
                // Exact username match
                {
                  case: {
                    $eq: ["$username", normalizedQuery],
                  },
                  then: 6,
                },

                // Username starts with the query
                {
                  case: {
                    $regexMatch: {
                      input: "$username",
                      regex: `^${term}`,
                      options: "i",
                    },
                  },
                  then: 5,
                },

                // Exact display name match
                {
                  case: {
                    $eq: [{ $toLower: "$displayName" }, normalizedQuery],
                  },
                  then: 4,
                },

                // Display name starts with the query
                {
                  case: {
                    $regexMatch: {
                      input: "$displayName",
                      regex: `^${term}`,
                      options: "i",
                    },
                  },
                  then: 3,
                },

                // Username contains the query
                {
                  case: {
                    $regexMatch: {
                      input: "$username",
                      regex: term,
                      options: "i",
                    },
                  },
                  then: 2,
                },
              ],

              // Display name contains the query
              default: 1,
            },
          },
        },
      },

      // Step 3: Sort by relevance, then alphabetically
      {
        $sort: {
          relevance: -1,
          username: 1,
          _id: 1,
        },
      },

      // Step 4: Return the 25 most relevant profiles
      { $limit: 25 },

      // Step 5: Return only allowed public fields
      {
        $project: {
          _id: 1,
          username: 1,
          displayName: 1,
          avatarUrl: 1,
        },
      },
    ]);

    return res.json({ profiles });
  } catch (error) {
    next(error);
  }
});

export default router;
