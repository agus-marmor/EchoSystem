import { Router } from "express";
import mongoose from "mongoose";
import Profile from "../models/profile.js";
import { requireSession } from "../middleware/require-session.js";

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

    const profile = await Profile.create({
      userId: new mongoose.Types.ObjectId(req.authSession.user.id),
      username: normalizedUsername,
      displayName: normalizedDisplayName,
    });

    return res.status(201).json({ profile });
  } catch (error) {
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

export default router;