import { describe, expect, it } from "vitest";
import { getSongGenres } from "../../services/song-genres.js";

const isrc = "USABC1200001";
const recording = {
  id: "12345678-1234-1234-1234-123456789012",
  isrcs: [isrc],
  tags: [{ name: "ROCK", count: 3 }, { name: "rock", count: 1 }, { name: "favorite", count: 2 }],
};
const provider = (recordings, count = recordings.length) => ({
  findByIsrc: async () => ({ count, recordings }),
});

describe("Optional song genre enrichment", () => {
  it("stores supported recording tags with source attribution", async () => {
    expect(await getSongGenres(isrc, provider([recording]))).toEqual({
      genres: ["rock"], genreSource: "musicbrainz",
      musicBrainzRecordingId: recording.id, genresFetchedAt: expect.any(Date),
    });
  });

  it("omits missing, ambiguous, or unverified recording metadata", async () => {
    expect(await getSongGenres(undefined)).toEqual({});
    expect(await getSongGenres(isrc, provider([]))).toEqual({});
    expect(await getSongGenres(isrc, provider([recording, recording]))).toEqual({});
    expect(await getSongGenres(isrc, provider([{ ...recording, isrcs: [] }]))).toEqual({});
    expect(await getSongGenres(isrc, provider([{ ...recording, tags: [] }]))).toEqual({});
  });

  it("allows reviews to proceed when the genre provider fails", async () => {
    expect(await getSongGenres(isrc, {
      findByIsrc: async () => { throw new Error("Timeout"); },
    })).toEqual({});
  });

  it("lets the backfill distinguish provider failures from unmatched metadata", async () => {
    const error = new Error("Provider unavailable");
    const source = { findByIsrc: async () => { throw error; } };
    await expect(getSongGenres(isrc, source, { propagateErrors: true })).rejects.toBe(error);
  });
});
