import { Router } from "express";
import Profile from "../models/profile.js";

const router = Router();

// only return public profile info
router.get("/:id", async (req, res, next) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
      return res.status(400).json({ error: "Invalid profile ID" });
    }

    const profile = await Profile.findById(req.params.id)
      .select("_id username displayName avatarUrl bio favoriteGenres")
      .lean();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({ profile });
  } catch (error) {
    next(error);
  }
});

export default router;
