
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express from "express";

// Mock the Deezer service before loading the Express router.
// This prevents tests from contacting the real Deezer API.
vi.mock("../../services/deezer.js", () => {
  class DeezerError extends Error {
    constructor(status, code, message) {
      super(message);
      this.name = "DeezerError";
      this.status = status;
      this.code = code;
    }
  }

  return {
    DeezerError,
    deezerService: {
      search: vi.fn(),
    },
  };
});

import musicRouter from "../../routes/music.js";
import { deezerService, DeezerError } from "../../services/deezer.js";

// Create a small Express app for testing.
const app = express();
app.use("/api/music", musicRouter);

const mockResult = {
  provider: "deezer",
  query: "Taylor Swift",
  page: 1,
  pageSize: 10,
  total: 1,
  hasMore: false,
  tracks: [
    {
      provider: "deezer",
      trackId: "12345",
      title: "Example Song",
      artist: "Example Artist",
      album: "Example Album",
      artworkUrl: "https://example.com/cover.jpg",
      durationMs: 210000,
      explicit: false,
    },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("GET /api/music/search", () => {
  it("returns 200 and normalized search results", async () => {
    deezerService.search.mockResolvedValue(mockResult);

    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Taylor Swift" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(mockResult);
    expect(deezerService.search).toHaveBeenCalledWith(
      "Taylor Swift",
      1,
      10
    );
  });

  it("uses default pagination values", async () => {
    deezerService.search.mockResolvedValue(mockResult);

    await request(app)
      .get("/api/music/search")
      .query({ q: "Drake" });

    expect(deezerService.search).toHaveBeenCalledWith(
      "Drake",
      1,
      10
    );
  });

  it("accepts custom pagination values", async () => {
    deezerService.search.mockResolvedValue(mockResult);

    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Drake", page: 2, limit: 5 });

    expect(res.status).toBe(200);
    expect(deezerService.search).toHaveBeenCalledWith(
      "Drake",
      2,
      5
    );
  });

  it("trims and normalizes query whitespace", async () => {
    deezerService.search.mockResolvedValue(mockResult);

    await request(app)
      .get("/api/music/search")
      .query({ q: "  Taylor   Swift  " });

    expect(deezerService.search).toHaveBeenCalledWith(
      "Taylor Swift",
      1,
      10
    );
  });

  it("rejects a missing search query", async () => {
    const res = await request(app)
      .get("/api/music/search");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_SEARCH");
    expect(deezerService.search).not.toHaveBeenCalled();
  });

  it("rejects an empty search query", async () => {
    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "   " });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_SEARCH");
    expect(deezerService.search).not.toHaveBeenCalled();
  });

  it("rejects queries longer than 100 characters", async () => {
    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "a".repeat(101) });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_SEARCH");
    expect(deezerService.search).not.toHaveBeenCalled();
  });

  it.each([
    { page: 0 },
    { page: -1 },
    { page: "abc" },
    { page: 1001 },
    { limit: 0 },
    { limit: -1 },
    { limit: "abc" },
    { limit: 26 },
  ])("rejects invalid pagination: %o", async (params) => {
    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Drake", ...params });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_SEARCH");
    expect(deezerService.search).not.toHaveBeenCalled();
  });

  it("returns 504 when Deezer times out", async () => {
    deezerService.search.mockRejectedValue(
      new DeezerError(
        504,
        "DEEZER_TIMEOUT",
        "Deezer did not respond in time"
      )
    );

    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Drake" });

    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe("DEEZER_TIMEOUT");
  });

  it("returns 503 and Retry-After when Deezer is rate limited", async () => {
    deezerService.search.mockRejectedValue(
      new DeezerError(
        503,
        "DEEZER_RATE_LIMITED",
        "Deezer rate limit reached"
      )
    );

    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Drake" });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DEEZER_RATE_LIMITED");
    expect(res.headers["retry-after"]).toBe("5");
  });

  it("returns 502 for upstream Deezer failures", async () => {
    deezerService.search.mockRejectedValue(
      new DeezerError(
        502,
        "DEEZER_UPSTREAM_ERROR",
        "Deezer returned an error"
      )
    );

    const res = await request(app)
      .get("/api/music/search")
      .query({ q: "Drake" });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("DEEZER_UPSTREAM_ERROR");
  });

  it("returns 500 for unexpected errors", async () => {
    deezerService.search.mockRejectedValue(
      new Error("Private internal failure")
    );

    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      const res = await request(app)
        .get("/api/music/search")
        .query({ q: "Drake" });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe("INTERNAL_ERROR");
      expect(res.body.error.message).toBe("Unexpected search error");
      expect(JSON.stringify(res.body)).not.toContain(
        "Private internal failure"
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
