import { getSongGenres } from "./song-genres.js";
import { MusicBrainzError } from "./musicbrainz.js";

export async function backfillSongGenres(collection, {
  enrich = (isrc) => getSongGenres(isrc, undefined, { propagateErrors: true }),
  limit = 100,
  dryRun = false,
} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10000) {
    throw new Error("Backfill limit must be between 1 and 10000");
  }
  const eligible = {
    provider: "deezer",
    isrc: { $type: "string", $regex: "^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$" },
    genreSource: { $exists: false },
    $or: [{ genres: { $exists: false } }, { genres: { $size: 0 } }],
  };
  const summary = { processed: 0, matched: 0, updated: 0, unmatched: 0, failed: 0, dryRun };
  const cursor = collection.find(eligible, { projection: { _id: 1, isrc: 1 } })
    .sort({ _id: 1 }).limit(limit);
  try {
    for await (const song of cursor) {
      summary.processed++;
      let metadata;
      try {
        metadata = await enrich(song.isrc);
      } catch (error) {
        // Provider failures stay eligible for a later run and are reported separately.
        if (!(error instanceof MusicBrainzError)) throw error;
        summary.failed++;
        continue;
      }
      if (!metadata.genres?.length) {
        summary.unmatched++;
        continue;
      }
      summary.matched++;
      if (dryRun) continue;
      // Recheck eligibility so concurrent enrichment cannot overwrite another result.
      const result = await collection.updateOne(
        { ...eligible, _id: song._id, isrc: song.isrc },
        { $set: metadata }
      );
      summary.updated += result.modifiedCount;
    }
  } finally {
    await cursor.close();
  }
  return summary;
}
