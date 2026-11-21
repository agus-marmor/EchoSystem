import { createRateLimiter } from "./rate-limiter.js";

export class MusicBrainzError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "MusicBrainzError";
    this.status = status;
  }
}

// Match the existing genre controls. Aliases use MusicBrainz's tag spelling.
export const recordingGenreTags = Object.freeze({
  indie: "indie",
  rock: "rock",
  pop: "pop",
  electronic: "electronic",
  "hip hop": "hip hop",
  rnb: "rhythm and blues",
  jazz: "jazz",
  metal: "metal",
  latin: "latin",
  classical: "classical",
  folk: "folk",
});

export function createMusicBrainzService({
  fetchImpl = fetch,
  now = Date.now,
  acquire = createRateLimiter({ maxRequests: 1, windowMs: 1100, now }), // MusicBrainz allows 1 request per second, but we add a small buffer to avoid hitting the limit.
  cacheTtlMs = 60 * 60_000, // 1 hour
  timeoutMs = 5000, // 5 seconds
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const cache = new Map();
  const pending = new Map();

  async function fetchRecordings(query, page, limit, attempt = 0) {
    await acquire();
    const url = new URL("https://musicbrainz.org/ws/2/recording/");
    url.searchParams.set("query", query);
    url.searchParams.set("fmt", "json");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("offset", String((page - 1) * limit));

    let response;
    try {
      response = await fetchImpl(url, {
        headers: {
          "User-Agent": "EchoSystem/1.0 (https://echosystem.social)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut = ["AbortError", "TimeoutError"].includes(error?.name);
      throw new MusicBrainzError(
        timedOut ? 504 : 502,
        timedOut ? "MusicBrainz request timed out" : "Could not contact MusicBrainz"
      );
    }

    if ([429, 503].includes(response.status)) {
      const retryAfter = response.headers?.get("retry-after");
      const seconds = retryAfter === null || retryAfter === undefined ? NaN : Number(retryAfter);
      const requestedDelay = Number.isFinite(seconds)
        ? seconds * 1000
        : Date.parse(retryAfter) - now();
      const delay = Math.max(2000 * 2 ** attempt, Number.isFinite(requestedDelay) ? requestedDelay : 0);
      // Retry transient refusals twice. Each attempt also acquires the shared limiter.
      // Long Retry-After values are surfaced to the caller instead of blocking a request.
      if (attempt < 2 && delay <= 30000) {
        await sleep(delay);
        return fetchRecordings(query, page, limit, attempt + 1);
      }
      throw new MusicBrainzError(503, "MusicBrainz is temporarily unavailable");
    }
    if (!response.ok) {
      throw new MusicBrainzError(502, "MusicBrainz returned an error");
    }

    let body;
    try {
      body = await response.json();
    } catch {
      throw new MusicBrainzError(502, "Invalid MusicBrainz response");
    }
    if (!Array.isArray(body?.recordings) || !Number.isSafeInteger(body.count) || body.count < 0) {
      throw new MusicBrainzError(502, "Invalid MusicBrainz response");
    }
    return body;
  }

  async function search(query, page, limit) {
    const key = JSON.stringify([query, page, limit]);
    const cached = cache.get(key);
    if (cached?.expiresAt > now()) return structuredClone(cached.result);
    cache.delete(key);
    if (pending.has(key)) return structuredClone(await pending.get(key));

    const promise = fetchRecordings(query, page, limit);
    pending.set(key, promise);
    try {
      const result = await promise;
      cache.set(key, { result, expiresAt: now() + cacheTtlMs });
      if (cache.size > 200) cache.delete(cache.keys().next().value);
      return structuredClone(result);
    } finally {
      pending.delete(key);
    }
  }

  function searchByGenre(genre, page = 1, limit = 10) {
    if (!Object.hasOwn(recordingGenreTags, genre)) {
      throw new MusicBrainzError(400, "Choose a supported genre");
    }
    if (!Number.isSafeInteger(page) || page < 1 ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 25) {
      throw new MusicBrainzError(400, "Invalid discovery pagination");
    }
    return search('tag:"' + recordingGenreTags[genre] + '"', page, limit);
  }

  function findByIsrc(isrc) {
    if (typeof isrc !== "string" || !/^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc)) {
      throw new MusicBrainzError(400, "Invalid ISRC");
    }
    return search("isrc:" + isrc, 1, 25);
  }

  return { searchByGenre, findByIsrc };
}

// All MusicBrainz requests from this API process share the same limiter.
export const musicBrainzService = createMusicBrainzService();
