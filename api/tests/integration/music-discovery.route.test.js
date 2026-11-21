import express from "express";
import { Decimal128, ObjectId } from "mongodb";
import request from "supertest";
import { expect, it, vi } from "vitest";
import Review from "../../models/review.js";
import Song from "../../models/song.js";
import musicDiscoveryRouter from "../../routes/music-discovery.js";
import { genreDiscoveryService } from "../../services/genre-discovery.js";
import { MusicBrainzError } from "../../services/musicbrainz.js";

it("exposes genre discovery with candidate pagination", async () => {
  const result = { genre: "rock", page: 2, pageSize: 10, recordingTotal: 30, hasMore: true, tracks: [] };
  const search = vi.spyOn(genreDiscoveryService, "search").mockResolvedValue(result);
  try {
    const app = express();
    app.use("/api/music", musicDiscoveryRouter);
    const response = await request(app).get("/api/music/discover?genre=rock&page=2");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(result);
    expect(search).toHaveBeenCalledExactlyOnceWith("rock", 2);
  } finally {
    search.mockRestore();
  }
});

it("rejects malformed discovery pagination before calling providers", async () => {
  const search = vi.spyOn(genreDiscoveryService, "search");
  try {
    const app = express();
    app.use("/api/music", musicDiscoveryRouter);
    expect((await request(app).get("/api/music/discover?genre=rock&page=abc")).status).toBe(400);
    expect(search).not.toHaveBeenCalled();
  } finally {
    search.mockRestore();
  }
});

it("reports MusicBrainz throttling with a retry header", async () => {
  const search = vi.spyOn(genreDiscoveryService, "search")
    .mockRejectedValue(new MusicBrainzError(503, "MusicBrainz is temporarily unavailable"));
  try {
    const app = express();
    app.use("/api/music", musicDiscoveryRouter);
    const response = await request(app).get("/api/music/discover?genre=rock");
    expect(response.status).toBe(503);
    expect(response.headers["retry-after"]).toBe("5");
  } finally {
    search.mockRestore();
  }
});

it("returns rounded ratings when MongoDB returns a Decimal128 average", async () => {
  const songId = new ObjectId();
  const find = vi.spyOn(Song, "find").mockReturnValue({
    select: () => ({
      lean: async () => [{ _id: songId, providerTrackId: "12345" }],
    }),
  });
  const aggregate = vi.spyOn(Review, "aggregate").mockResolvedValue([
    { _id: songId, average: Decimal128.fromString("4.375"), count: 2 },
  ]);

  try {
    const app = express();
    app.use("/api/music", musicDiscoveryRouter);

    const response = await request(app)
      .get("/api/music/ratings")
      .query({ trackIds: "12345,67890" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ratings: {
        "12345": { count: 2, average: 4.38, score: 88 },
        "67890": { count: 0, average: null, score: null },
      },
    });
  } finally {
    find.mockRestore();
    aggregate.mockRestore();
  }
});
