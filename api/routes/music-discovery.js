import { Router } from "express";
import Song from "../models/song.js";
import Review from "../models/review.js";
import { deezerService, DeezerError } from "../services/deezer.js";

const router = Router();

const genres = ["indie", "rock", "pop", "electronic", "hip hop", "rnb", "jazz", "metal", "latin", "classical", "folk"];

// calculate the community score from every saved review, not a page of results
router.get("/ratings", async (req, res, next) => {
  try {
    const raw = req.query.trackIds;
    if (typeof raw !== "string") {
      return res.status(400).json({ error: "Provide trackIds as comma-separated Deezer IDs" });
    }

    const trackIds = [...new Set(raw.split(","))];
    if (trackIds.length < 1 || trackIds.length > 25 || trackIds.some((id) => !/^[1-9]\d*$/.test(id))) {
      return res.status(400).json({ error: "Provide 1-25 valid Deezer track IDs" });
    }

    const songs = await Song.find({ provider: "deezer", providerTrackId: { $in: trackIds } })
      .select("_id providerTrackId")
      .lean();

    const grouped = songs.length ? await Review.aggregate([
      { $match: { songId: { $in: songs.map((song) => song._id) } } },
      { $group: { _id: "$songId", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]) : [];

    const stats = new Map(grouped.map((entry) => [String(entry._id), entry]));
    const ratings = Object.fromEntries(trackIds.map((id) => [id, { count: 0, average: null, score: null }]));

    for (const song of songs) {
      const result = stats.get(String(song._id));
      if (!result) continue;

      const average = Number(result.average);
      ratings[song.providerTrackId] = {
        count: result.count,
        average: Number(average.toFixed(2)),
        score: Math.round((average / 5) * 100),
      };
    }

    return res.json({ ratings });
  } catch (error) {
    next(error);
  }
});

// choose a deezer search result that has no reviews on echosystem
router.get("/surprise", async (req, res, next) => {
  try {
    const genre = req.query.genre;
    if (typeof genre !== "string" || !genres.includes(genre)) {
      return res.status(400).json({ error: "Choose a supported genre" });
    }

    const startPage = 1 + Math.floor(Math.random() * 5);
    const candidates = [];

    for (let offset = 0; offset < 3; offset++) {
      const page = ((startPage + offset - 1) % 5) + 1;
      const result = await deezerService.search(genre, page, 25);
      candidates.push(...result.tracks.filter((song) => /^[1-9]\d*$/.test(song.trackId)));
    }

    const ids = [...new Set(candidates.map((song) => song.trackId))];
    const existing = await Song.find({ provider: "deezer", providerTrackId: { $in: ids } })
      .select("_id providerTrackId")
      .lean();
    const reviewedIds = await Review.distinct("songId", { songId: { $in: existing.map((song) => song._id) } });
    const reviewed = new Set(reviewedIds.map(String));
    const taken = new Set(existing.filter((song) => reviewed.has(String(song._id))).map((song) => song.providerTrackId));
    const unreviewed = candidates.filter((song) => !taken.has(song.trackId));

    if (!unreviewed.length) {
      return res.status(404).json({ error: "No unreviewed tracks found in this sample. Try again." });
    }

    const track = unreviewed[Math.floor(Math.random() * unreviewed.length)];
    return res.json({ track, genre, unratedOnEchoSystem: true });
  } catch (error) {
    if (error instanceof DeezerError) {
      return res.status(error.status).json({ error: error.message });
    }
    next(error);
  }
});

export default router;
