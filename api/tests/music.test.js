import { test } from "vitest";
import assert from "node:assert/strict";
import { createDeezerService, createRateLimiter, DeezerError } from "../services/deezer.js";

const track = { id: 12345, title: "Example", artist: { name: "Artist" }, album: { title: "Album", cover_medium: "https://example.com/a.jpg" }, duration: 210, explicit_lyrics: true };
const ok = (data = [track], total = data.length) => ({ ok: true, status: 200, json: async () => ({ data, total }) });

test("maps song fields and pagination; uses Deezer index", async () => {
  let target;
  const service = createDeezerService({ fetchImpl: async (url) => { target = url; return ok([track], 21); } });
  const result = await service.search("Bad Bunny", 2, 10);
  assert.equal(target.searchParams.get("index"), "10");
  assert.equal(target.searchParams.get("limit"), "10");
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.tracks[0], { provider: "deezer", trackId: "12345", title: "Example", artist: "Artist", album: "Album", artworkUrl: "https://example.com/a.jpg", durationMs: 210000, explicit: true });
});

test("empty results have an empty array", async () => {
  const service = createDeezerService({ fetchImpl: async () => ok([], 0) });
  assert.deepEqual((await service.search("missing", 1, 10)).tracks, []);
});

test("repeated requests use cached responses", async () => {
  let calls = 0;
  const service = createDeezerService({ fetchImpl: async () => { calls++; return ok(); } });
  await service.search("same", 1, 10);
  await service.search("same", 1, 10);
  assert.equal(calls, 1);
});

test("identical simultaneous requests share one upstream fetch", async () => {
  let calls = 0;
  const service = createDeezerService({ fetchImpl: async () => { calls++; await new Promise((resolve) => setTimeout(resolve, 10)); return ok(); } });
  const [a, b] = await Promise.all([service.search("same", 1, 10), service.search("same", 1, 10)]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
});

test("Deezer quota error in HTTP 200 response maps to 503", async () => {
  const service = createDeezerService({ fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ error: { code: 4, message: "Quota exceeded" } }) }) });
  await assert.rejects(service.search("x", 1, 10), (error) => error instanceof DeezerError && error.status === 503);
});

test("HTTP 429 and upstream errors map to service errors", async () => {
  for (const [status, expected] of [[429, 503], [500, 502]]) {
    const service = createDeezerService({ fetchImpl: async () => ({ status, ok: false }) });
    await assert.rejects(service.search("x", 1, 10), (error) => error.status === expected);
  }
});

test("timeouts map to 504; other network failures to 502", async () => {
  const timeout = createDeezerService({ fetchImpl: async () => { throw new DOMException("Timed out", "TimeoutError"); } });
  await assert.rejects(timeout.search("x", 1, 10), (error) => error.status === 504);
  const network = createDeezerService({ fetchImpl: async () => { throw new Error("network unavailable"); } });
  await assert.rejects(network.search("x", 1, 10), (error) => error.status === 502);
});

test("rate limiter allows at most 50 requests per 5 second window", async () => {
  let time = 0;
  const acquire = createRateLimiter({ now: () => time, sleep: async (ms) => { time += ms; } });
  const starts = [];
  await Promise.all(Array.from({ length: 51 }, async () => { await acquire(); starts.push(time); }));
  assert.equal(starts.filter((x) => x < 5000).length, 50);
  assert.equal(starts[50], 5000);
});

test("cache expires", async () => {
  let clock = 0;
  let calls = 0;
  const service = createDeezerService({ now: () => clock, cacheTtlMs: 5 * 60_000, fetchImpl: async () => { calls++; return ok(); } });
  await service.search("x", 1, 10);
  clock = 300_001;
  await service.search("x", 1, 10);
  assert.equal(calls, 2);
});
