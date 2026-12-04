import { Router } from "express";
import Song from "../models/song.js";
import { deezerService, DeezerError } from "../services/deezer.js";

const router = Router();

router.get("/:trackId", async (req, res, next) => {
  try {
    const { trackId } = req.params;

    if (!/^[1-9]\d*$/.test(trackId)) {
      return res.status(400).json({ error: "Invalid track ID" });
    }

    // use the saved song if it already exists in the database
    const saved = await Song.findOne({
      provider: "deezer",
      providerTrackId: trackId,
    }).lean();
    const song = saved ?? await deezerService.getTrack(trackId);

    return res.json({
      song: {
        provider: "deezer",
        trackId,
        title: song.title,
        artist: song.artist.name,
        album: song.release.title,
        artworkUrl: song.release.coverUrl ?? null,
        durationMs: song.durationSeconds * 1000,
        explicit: song.explicit,
      },
      genres: saved?.genres ?? [],
      externalUrl: song.externalUrl,
    });
  } catch (error) {
    if (error instanceof DeezerError) {
      return res.status(error.status).json({ error: error.message });
    }

    next(error);
  }
});

export default router;
