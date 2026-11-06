import { describe, expect, it, vi } from "vitest";
import { createDeezerService } from "../../services/deezer.js";

function trackResponse(overrides = {}) {
  return {
    id: 12345,
    title: "Example Song",
    title_version: "",
    duration: 210,
    explicit_lyrics: false,
    link: "https://www.deezer.com/track/12345",
    artist: { id: 101, name: "Example Artist" },
    album: {
      id: 202,
      title: "Example Release",
      cover_medium: "https://example.com/cover.jpg",
    },
    ...overrides,
  };
}

function serviceFor(body) {
  const fetchImpl = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => body,
  });

  const acquire = vi.fn().mockResolvedValue(undefined);

  return {
    service: createDeezerService({
      fetchImpl,
      acquire,
      now: () => 1000,
    }),
    fetchImpl,
    acquire,
  };
}

describe("Deezer track details", () => {
  describe("Metadata mapping", () => {
    it("maps track metadata and uses the shared limiter", async () => {
      const { service, fetchImpl, acquire } = serviceFor(
        trackResponse({ isrc: "QMFMF2447055" })
      );

      const result = await service.getTrack("12345");

      expect(acquire).toHaveBeenCalledTimes(1);
      expect(fetchImpl).toHaveBeenCalledWith(
        "https://api.deezer.com/track/12345",
        expect.objectContaining({
          signal: expect.any(AbortSignal),
        })
      );

      expect(result).toMatchObject({
        provider: "deezer",
        providerTrackId: "12345",
        isrc: "QMFMF2447055",
        artist: {
          providerArtistId: "101",
          name: "Example Artist",
        },
        release: {
          providerReleaseId: "202",
          title: "Example Release",
        },
        durationSeconds: 210,
        explicit: false,
        metadataFetchedAt: new Date(1000),
      });
    });

    it("supports metadata without optional artwork or ISRC", async () => {
      const { service } = serviceFor(
        trackResponse({
          album: { id: 202, title: "Single" },
        })
      );

      const result = await service.getTrack("12345");

      expect(result.isrc).toBeUndefined();
      expect(result.release.coverUrl).toBeUndefined();
    });
  });

  describe("Response validation", () => {
    it.each([
      ["wrong track", { id: 999 }],
      ["missing artist", { artist: null }],
      ["invalid duration", { duration: -1 }],
    ])("rejects %s in a track response", async (_description, overrides) => {
      const { service } = serviceFor(trackResponse(overrides));

      await expect(service.getTrack("12345")).rejects.toMatchObject({
        status: 502,
        code: "DEEZER_BAD_RESPONSE",
      });
    });
  });

  describe("Upstream errors", () => {
    it.each([
      [800, 404, "TRACK_NOT_FOUND"],
      [4, 503, "DEEZER_RATE_LIMITED"],
    ])("handles Deezer error code %s inside HTTP 200", async (
      code,
      status,
      expectedCode
    ) => {
      const { service } = serviceFor({
        error: { code },
      });

      await expect(service.getTrack("12345")).rejects.toMatchObject({
        status,
        code: expectedCode,
      });
    });
  });
});