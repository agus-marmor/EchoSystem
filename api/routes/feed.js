import { Router } from "express";
import Profile from "../models/profile.js";
import Review from "../models/review.js";
import Song from "../models/song.js";
import Friendship from "../models/friendship.js";
import { requireSession } from "../middleware/require-session.js";

const router = Router();

router.get("/", (req, res, next) => {
  if (req.query.scope === "friends") return requireSession(req, res, next);
  next();
}, async (req, res, next) => {
  try {
    const {
      page: pageValue = "1",
      limit: limitValue = "20",
      scope = "community",
    } = req.query;

    const isPositiveInteger = (value) =>
      typeof value === "string" && /^[1-9]\d*$/.test(value);

    if (
      Object.keys(req.query).some((key) => !["page", "limit", "scope"].includes(key)) ||
      !["community", "friends"].includes(scope) ||
      !isPositiveInteger(pageValue) ||
      !isPositiveInteger(limitValue)
    ) {
      return res.status(400).json({ error: "Invalid feed query" });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (page > 1000 || limit > 25) {
      return res.status(400).json({ error: "Page must be 1-1000 and limit must be 1-25" });
    }

    // only include accepted friends before paginating the feed
    let filter = {};

    if (scope === "friends") {
      const profile = await Profile.findOne({ userId: req.authSession.user.id })
        .select("_id")
        .lean();

      if (!profile) {
        return res.status(404).json({ error: "Profile not found" });
      }

      const friendships = await Friendship.find({
        status: "accepted",
        $or: [{ requesterId: profile._id }, { recipientId: profile._id }],
      })
        .select("requesterId recipientId")
        .lean();

      // get the other profile in each friendship
      const ids = friendships.map((item) =>
        item.requesterId.equals(profile._id) ? item.recipientId : item.requesterId
      );

      filter = { profileId: { $in: ids } };
    }

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .select("_id profileId songId rating text createdAt updatedAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);

    const authorIds = [...new Set(
      reviews.flatMap(({ profileId }) => profileId ? [profileId.toString()] : [])
    )];
    const songIds = [...new Set(reviews.map(({ songId }) => songId.toString()))];

    const [authors, songs] = await Promise.all([
      Profile.find({ _id: { $in: authorIds } })
        .select("_id username displayName avatarUrl")
        .lean(),
      Song.find({ _id: { $in: songIds } })
        .select("_id provider providerTrackId title artist.name release.title release.coverUrl durationSeconds externalUrl")
        .lean(),
    ]);

    const authorsById = new Map(authors.map((author) => [author._id.toString(), author]));
    const songsById = new Map(songs.map((song) => [song._id.toString(), song]));

    return res.json({
      reviews: reviews.map((review) => ({
        ...review,
        author: authorsById.get(review.profileId?.toString()) ?? null,
        song: songsById.get(review.songId.toString()) ?? null,
      })),
      page,
      pageSize: limit,
      total,
      hasMore: page * limit < total,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
