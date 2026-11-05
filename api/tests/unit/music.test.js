import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  createDeezerService,
  createRateLimiter,
  DeezerError,
} from "../../services/deezer.js";

const track = {
  id: 12345,
  title: "Example",
  artist: { name: "Artist" },
  album: {
    title: "Album",
    cover_medium: "https://example.com/a.jpg",
  },
  duration: 210,
  explicit_lyrics: true,
};

function ok(data = [track], total = data.length) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ data, total }),
  };
}

describe("Deezer music search", () => {
  describe("Search results", () => {
    it("maps song fields and pagination using the Deezer index", async () => {
      let target;

      const service = createDeezerService({
        fetchImpl: async (url) => {
          target = url;
          return ok([track], 21);
        },
      });

      const result = await service.search("Bad Bunny", 2, 10);

      assert.equal(target.searchParams.get("index"), "10");
      assert.equal(target.searchParams.get("limit"), "10");
      assert.equal(result.hasMore, true);

      assert.deepEqual(result.tracks[0], {
        provider: "deezer",
        trackId: "12345",
        title: "Example",
        artist: "Artist",
        album: "Album",
        artworkUrl: "https://example.com/a.jpg",
        durationMs: 210000,
        explicit: true,
      });
    });

    it("returns an empty array when no results match", async () => {
      const service = createDeezerService({
        fetchImpl: async () => ok([], 0),
      });

      const result = await service.search("missing", 1, 10);

      assert.deepEqual(result.tracks, []);
    });
  });

  describe("Caching", () => {
    it("reuses cached responses for repeated requests", async () => {
      let calls = 0;

      const service = createDeezerService({
        fetchImpl: async () => {
          calls++;
          return ok();
        },
      });

      await service.search("same", 1, 10);
      await service.search("same", 1, 10);

      assert.equal(calls, 1);
    });

    it("fetches a new response after the cache expires", async () => {
      let clock = 0;
      let calls = 0;

      const service = createDeezerService({
        now: () => clock,
        cacheTtlMs: 5 * 60_000,
        fetchImpl: async () => {
          calls++;
          return ok();
        },
      });

      await service.search("x", 1, 10);

      clock = 300_001;

      await service.search("x", 1, 10);

      assert.equal(calls, 2);
    });
  });

  describe("Concurrent requests", () => {
    it("shares one upstream fetch for identical simultaneous requests", async () => {
      let calls = 0;

      const service = createDeezerService({
        fetchImpl: async () => {
          calls++;

          await new Promise((resolve) => setTimeout(resolve, 10));

          return ok();
        },
      });

      const [first, second] = await Promise.all([
        service.search("same", 1, 10),
        service.search("same", 1, 10),
      ]);

      assert.equal(calls, 1);
      assert.deepEqual(first, second);
    });
  });

  describe("Rate limiting", () => {
    it("allows at most 50 requests per five-second window", async () => {
      let time = 0;

      const acquire = createRateLimiter({
        now: () => time,
        sleep: async (milliseconds) => {
          time += milliseconds;
        },
      });

      const starts = [];

      await Promise.all(
        Array.from({ length: 51 }, async () => {
          await acquire();
          starts.push(time);
        })
      );

      assert.equal(
        starts.filter((start) => start < 5000).length,
        50
      );
      assert.equal(starts[50], 5000);
    });
  });

  describe("Upstream errors", () => {
    it("maps a quota error inside HTTP 200 to HTTP 503", async () => {
      const service = createDeezerService({
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            error: {
              code: 4,
              message: "Quota exceeded",
            },
          }),
        }),
      });

      await assert.rejects(
        service.search("x", 1, 10),
        (error) => error instanceof DeezerError && error.status === 503
      );
    });

    it.each([
      [429, 503],
      [500, 502],
    ])("maps upstream HTTP %s to HTTP %s", async (status, expected) => {
      const service = createDeezerService({
        fetchImpl: async () => ({
          status,
          ok: false,
        }),
      });

      await assert.rejects(
        service.search("x", 1, 10),
        (error) => error.status === expected
      );
    });

    it("maps timeouts to HTTP 504", async () => {
      const service = createDeezerService({
        fetchImpl: async () => {
          throw new DOMException("Timed out", "TimeoutError");
        },
      });

      await assert.rejects(
        service.search("x", 1, 10),
        (error) => error.status === 504
      );
    });

    it("maps other network failures to HTTP 502", async () => {
      const service = createDeezerService({
        fetchImpl: async () => {
          throw new Error("network unavailable");
        },
      });

      await assert.rejects(
        service.search("x", 1, 10),
        (error) => error.status === 502
      );
    });
  });
});