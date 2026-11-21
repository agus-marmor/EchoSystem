import { deezerService } from "./deezer.js";
import { musicBrainzService, MusicBrainzError, recordingGenreTags } from "./musicbrainz.js";

export function createGenreDiscoveryService({
  musicBrainz = musicBrainzService,
  deezer = deezerService,
  now = Date.now,
  cacheTtlMs = 60 * 60_000,
} = {}) {
  const cache = new Map();
  const pending = new Map();

  async function discover(genre, page) {
    const result = await musicBrainz.searchByGenre(genre, page, 10);
    const tracks = new Map();
    const checkedIsrcs = new Set();

    // Bound provider work to ten recordings and two identifiers per recording.
    for (const recording of result.recordings.slice(0, 10)) {
      const matchesTag = recording.tags?.some(
        (tag) => typeof tag.name === "string" &&
          tag.name.trim().toLowerCase() === recordingGenreTags[genre]
      );
      if (!matchesTag || !Array.isArray(recording.isrcs)) continue;

      for (const isrc of recording.isrcs.slice(0, 2)) {
        if (typeof isrc !== "string" || !/^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc) ||
            checkedIsrcs.has(isrc)) continue;
        checkedIsrcs.add(isrc);
        const song = await deezer.getTrackByIsrc(isrc);
        if (!song) continue;
        tracks.set(song.providerTrackId, {
          provider: song.provider,
          trackId: song.providerTrackId,
          title: song.title,
          artist: song.artist.name,
          album: song.release.title,
          artworkUrl: song.release.coverUrl ?? null,
          durationMs: song.durationSeconds * 1000,
          explicit: song.explicit,
        });
        break;
      }
    }

    return {
      genre,
      page,
      pageSize: 10,
      // Pagination refers to MusicBrainz candidates; some pages can have no matches.
      recordingTotal: result.count,
      hasMore: page * 10 < result.count,
      tracks: [...tracks.values()],
    };
  }

  async function search(genre, page = 1) {
    if (typeof genre !== "string" || !Object.hasOwn(recordingGenreTags, genre)) {
      throw new MusicBrainzError(400, "Choose a supported genre");
    }
    if (!Number.isSafeInteger(page) || page < 1 || page > 100) {
      throw new MusicBrainzError(400, "Provide a page from 1 to 100");
    }
    const key = JSON.stringify([genre, page]);
    const cached = cache.get(key);
    if (cached?.expiresAt > now()) return structuredClone(cached.result);
    cache.delete(key);
    if (pending.has(key)) return structuredClone(await pending.get(key));
    const promise = discover(genre, page);
    pending.set(key, promise);
    try {
      const result = await promise;
      cache.set(key, { result, expiresAt: now() + cacheTtlMs });
      if (cache.size > 100) cache.delete(cache.keys().next().value);
      return structuredClone(result);
    } finally {
      pending.delete(key);
    }
  }

  return { search };
}

export const genreDiscoveryService = createGenreDiscoveryService();
