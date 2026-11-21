import express from "express";
import { ObjectId } from "mongodb";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import Song from "../../models/song.js";
import Review from "../../models/review.js";
import { genreDiscoveryService } from "../../services/genre-discovery.js";
import { MusicBrainzError } from "../../services/musicbrainz.js";
import musicDiscoveryRouter from "../../routes/music-discovery.js";

const app = express();
app.use("/api/music", musicDiscoveryRouter);
const track = { provider: "deezer", trackId: "12345", title: "Verified rock track" };
const page = (tracks = [track], recordingTotal = 1) => ({
  genre: "rock", pageSize: 10, recordingTotal, tracks,
});

afterEach(() => vi.restoreAllMocks());

describe("Genre-based Surprise Me", () => {
  it("uses verified discovery matches and excludes reviewed tracks", async () => {
    const reviewedId = new ObjectId();
    const savedUnreviewedId = new ObjectId();
    const search = vi.spyOn(genreDiscoveryService, "search").mockResolvedValue(page([
      track, { ...track, trackId: "67890" },
    ]));
    vi.spyOn(Song, "find").mockReturnValue({
      select: () => ({ lean: async () => [
        { _id: reviewedId, providerTrackId: "12345" },
        { _id: savedUnreviewedId, providerTrackId: "67890" },
      ] }),
    });
    vi.spyOn(Review, "distinct").mockResolvedValue([reviewedId]);

    const response = await request(app).get("/api/music/surprise?genre=rock");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      track: { ...track, trackId: "67890" }, genre: "rock", unratedOnEchoSystem: true,
    });
    expect(search).toHaveBeenCalledExactlyOnceWith("rock", 1);
  });

  it("bounds sampled pages and avoids fetching the same page twice", async () => {
    const search = vi.spyOn(genreDiscoveryService, "search").mockResolvedValue(page([], 100));
    const find = vi.spyOn(Song, "find");
    const response = await request(app).get("/api/music/surprise?genre=rock");
    expect(response.status).toBe(404);
    expect(search).toHaveBeenCalledTimes(3);
    const pages = search.mock.calls.map(([, number]) => number);
    expect(new Set(pages).size).toBe(3);
    expect(pages.every((number) => number >= 1 && number <= 5)).toBe(true);
    expect(find).not.toHaveBeenCalled();
  });

  it("returns 404 when every verified match already has a review", async () => {
    const songId = new ObjectId();
    vi.spyOn(genreDiscoveryService, "search").mockResolvedValue(page());
    vi.spyOn(Song, "find").mockReturnValue({
      select: () => ({ lean: async () => [{ _id: songId, providerTrackId: track.trackId }] }),
    });
    vi.spyOn(Review, "distinct").mockResolvedValue([songId]);
    expect((await request(app).get("/api/music/surprise?genre=rock")).status).toBe(404);
  });

  it.each(["", "?genre=constructor", "?genre=invalid", "?genre=rock&genre=pop"])(
    "rejects invalid genre input %s", async (query) => {
      const search = vi.spyOn(genreDiscoveryService, "search");
      expect((await request(app).get("/api/music/surprise" + query)).status).toBe(400);
      expect(search).not.toHaveBeenCalled();
    }
  );

  it("returns a retryable provider error without falling back to text search", async () => {
    vi.spyOn(genreDiscoveryService, "search")
      .mockRejectedValue(new MusicBrainzError(503, "MusicBrainz is temporarily unavailable"));
    const response = await request(app).get("/api/music/surprise?genre=rock");
    expect(response.status).toBe(503);
    expect(response.headers["retry-after"]).toBe("5");
  });
});
