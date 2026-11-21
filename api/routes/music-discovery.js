import { Router } from "express";
import Song from "../models/song.js";
import Review from "../models/review.js";
import { DeezerError } from "../services/deezer.js";
import { MusicBrainzError, recordingGenreTags } from "../services/musicbrainz.js";
import { genreDiscoveryService } from "../services/genre-discovery.js";

const router = Router();

router.get("/discover", async (req, res, next) => {
  const rawPage = req.query.page;
  if (rawPage !== undefined && (typeof rawPage !== "string" || !/^[1-9]\d*$/.test(rawPage))) {
    return res.status(400).json({ error: "Provide a page from 1 to 100" });
  }
  try {
    const result = await genreDiscoveryService.search(
      req.query.genre, rawPage === undefined ? 1 : Number(rawPage)
    );
    return res.json(result);
  } catch (error) {
    if (error instanceof MusicBrainzError || error instanceof DeezerError) {
      if (error.status === 503) res.set("Retry-After", "5");
      return res.status(error.status).json({ error: error.message });
    }
    next(error);
  }
});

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

// Sample verified genre matches and exclude tracks with existing reviews.
router.get("/surprise", async (req, res, next) => {
  try {
    const genre = req.query.genre;
    if (typeof genre !== "string" || !Object.hasOwn(recordingGenreTags, genre)) {
      return res.status(400).json({ error: "Choose a supported genre" });
    }

    const firstPage = await genreDiscoveryService.search(genre, 1);
    const candidates = new Map(firstPage.tracks.map((track) => [track.trackId, track]));
    const pageCount = Math.min(5, Math.ceil(firstPage.recordingTotal / firstPage.pageSize));
    const remainingPages = Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => i + 2);

    // Fetch at most two additional pages, sharing discovery's cache and limiter.
    for (let offset = 0; offset < 2 && remainingPages.length; offset++) {
      const index = Math.floor(Math.random() * remainingPages.length);
      const [page] = remainingPages.splice(index, 1);
      const result = await genreDiscoveryService.search(genre, page);
      for (const track of result.tracks) candidates.set(track.trackId, track);
    }

    const ids = [...candidates.keys()];
    if (!ids.length) {
      return res.status(404).json({ error: "No unreviewed tracks found in this sample. Try again." });
    }
    const existing = await Song.find({ provider: "deezer", providerTrackId: { $in: ids } })
      .select("_id providerTrackId")
      .lean();
    const reviewedIds = await Review.distinct("songId", { songId: { $in: existing.map((song) => song._id) } });
    const reviewed = new Set(reviewedIds.map(String));
    const taken = new Set(existing.filter((song) => reviewed.has(String(song._id))).map((song) => song.providerTrackId));
    const unreviewed = [...candidates.values()].filter((song) => !taken.has(song.trackId));

    if (!unreviewed.length) {
      return res.status(404).json({ error: "No unreviewed tracks found in this sample. Try again." });
    }

    const track = unreviewed[Math.floor(Math.random() * unreviewed.length)];
    return res.json({ track, genre, unratedOnEchoSystem: true });
  } catch (error) {
    if (error instanceof DeezerError || error instanceof MusicBrainzError) {
      if (error.status === 503) res.set("Retry-After", "5");
      return res.status(error.status).json({ error: error.message });
    }
    next(error);
  }
});

export default router;
