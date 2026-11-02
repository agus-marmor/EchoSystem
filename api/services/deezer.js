const WINDOW_MS = 5_000;
const MAX_REQUESTS = 50;
const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 200;

export class DeezerError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "DeezerError";
    this.status = status;
    this.code = code;
  }
}

// FIFO reservations; all requests from this instance use the same clock/window.
export function createRateLimiter({
  maxRequests = MAX_REQUESTS,
  windowMs = WINDOW_MS,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const timestamps = [];
  let queue = Promise.resolve();

  return function acquire() {
    const reservation = queue.then(async () => {
      while (true) {
        const current = now();
        while (timestamps.length && timestamps[0] <= current - windowMs) {
          timestamps.shift();
        }
        if (timestamps.length < maxRequests) {
          timestamps.push(current);
          return;
        }
        await sleep(Math.max(1, timestamps[0] + windowMs - current));
      }
    });
    queue = reservation.catch(() => {}); // a failed reservation cannot block others
    return reservation;
  };
}

function mapTrack(track) {
  return {
    provider: "deezer",
    trackId: String(track.id),
    title: track.title,
    artist: track.artist?.name ?? "Unknown Artist",
    album: track.album?.title ?? "Unknown Album",
    artworkUrl: track.album?.cover_medium ?? null,
    durationMs: Math.round(track.duration * 1000),
    explicit: Boolean(track.explicit_lyrics),
  };
}

export function createDeezerService({
  fetchImpl = fetch,
  now = Date.now,
  acquire = createRateLimiter({ now }),
  cacheTtlMs = CACHE_TTL_MS,
  timeoutMs = 4_000,
} = {}) {
  const cache = new Map();
  const pending = new Map();

  async function fetchPage(query, page, limit) {
    await acquire();
    const url = new URL("https://api.deezer.com/search");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("index", String((page - 1) * limit));

    let response;
    try {
      response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "TimeoutError") {
        throw new DeezerError(504, "DEEZER_TIMEOUT", "Deezer did not respond in time");
      }
      throw new DeezerError(502, "DEEZER_UNAVAILABLE", "Could not contact Deezer");
    }

    if (response.status === 429) {
      throw new DeezerError(503, "DEEZER_RATE_LIMITED", "Deezer rate limit reached");
    }
    if (!response.ok) {
      throw new DeezerError(502, "DEEZER_UPSTREAM_ERROR", "Deezer returned an error");
    }

    let body;
    try {
      body = await response.json();
    } catch {
      throw new DeezerError(502, "DEEZER_BAD_RESPONSE", "Invalid Deezer response");
    }
    // Deezer can return HTTP 200 with an error payload.
    if (body?.error) {
      if (Number(body.error.code) === 4) {
        throw new DeezerError(503, "DEEZER_RATE_LIMITED", "Deezer rate limit reached");
      }
      throw new DeezerError(502, "DEEZER_UPSTREAM_ERROR", "Deezer returned an error");
    }
    if (!Array.isArray(body?.data) || !Number.isSafeInteger(body.total) || body.total < 0) {
      throw new DeezerError(502, "DEEZER_BAD_RESPONSE", "Invalid Deezer response");
    }

    return {
      provider: "deezer",
      query,
      page,
      pageSize: limit,
      total: body.total,
      hasMore: page * limit < body.total,
      tracks: body.data.map(mapTrack),
    };
  }

  async function search(query, page, limit) {
    const key = JSON.stringify([query, page, limit]);
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now()) return cached.result;
    if (cached) cache.delete(key);
    if (pending.has(key)) return pending.get(key);

    const promise = fetchPage(query, page, limit);
    pending.set(key, promise);
    try {
      const result = await promise;
      cache.delete(key);
      cache.set(key, { result, expiresAt: now() + cacheTtlMs });
      if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
      return result;
    } finally {
      pending.delete(key);
    }
  }

  return { search };
}

// One shared service per backend process, imported by the music route.
export const deezerService = createDeezerService();
