import { musicBrainzService, recordingGenreTags } from "./musicbrainz.js";

export async function getSongGenres(
  isrc,
  musicBrainz = musicBrainzService,
  { propagateErrors = false } = {}
) {
  if (typeof isrc !== "string" || !/^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc)) return {};

  try {
    const result = await musicBrainz.findByIsrc(isrc);
    const matches = result.recordings.filter(
      (recording) => Array.isArray(recording.isrcs) && recording.isrcs.includes(isrc)
    );
    // Multiple recordings for one ISRC need disambiguation before storing attribution.
    if (result.count !== 1 || matches.length !== 1) return {};
    const recording = matches[0];
    if (typeof recording.id !== "string" ||
        !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(recording.id)) return {};
    const tags = new Set(
      (recording.tags ?? [])
        .filter((tag) => typeof tag.name === "string" && tag.count > 0)
        .map((tag) => tag.name.trim().toLowerCase())
    );
    const genres = Object.keys(recordingGenreTags).filter(
      (genre) => tags.has(recordingGenreTags[genre])
    );
    if (!genres.length) return {};
    return {
      genres,
      genreSource: "musicbrainz",
      musicBrainzRecordingId: recording.id,
      genresFetchedAt: new Date(),
    };
  } catch (error) {
    if (propagateErrors) throw error;
    // Optional enrichment must not prevent saving a review during provider outages.
    return {};
  }
}
