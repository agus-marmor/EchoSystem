import { describe, expect, it, vi } from "vitest";
import { createGenreDiscoveryService } from "../../services/genre-discovery.js";

const isrc = "USABC1200001";
const recording = { tags: [{ name: "rock" }], isrcs: [isrc] };
const song = {
  provider: "deezer", providerTrackId: "123", title: "Song",
  artist: { name: "Artist" }, release: { title: "Release" },
  durationSeconds: 200, explicit: false,
};

function setup(recordings = [recording], match = song) {
  const musicBrainz = { searchByGenre: vi.fn(async () => ({ count: 21, recordings })) };
  const deezer = { getTrackByIsrc: vi.fn(async () => match) };
  const service = createGenreDiscoveryService({ musicBrainz, deezer });
  return { service, musicBrainz, deezer };
}

describe("Genre discovery", () => {
  it("maps verified tracks and caches concurrent requests", async () => {
    const { service, musicBrainz, deezer } = setup([recording, recording]);
    const [result] = await Promise.all([service.search("rock"), service.search("rock")]);
    expect(result).toMatchObject({
      genre: "rock", page: 1, recordingTotal: 21, hasMore: true,
      tracks: [{ provider: "deezer", trackId: "123", title: "Song", durationMs: 200000 }],
    });
    await service.search("rock");
    expect(musicBrainz.searchByGenre).toHaveBeenCalledTimes(1);
    expect(deezer.getTrackByIsrc).toHaveBeenCalledExactlyOnceWith(isrc);
  });

  it("omits missing ISRCs and recordings without the selected tag", async () => {
    const { service, deezer } = setup([
      { ...recording, tags: [{ name: "pop" }] },
      { ...recording, isrcs: [] },
    ]);
    expect((await service.search("rock")).tracks).toEqual([]);
    expect(deezer.getTrackByIsrc).not.toHaveBeenCalled();
  });

  it("returns an empty candidate page when no Deezer track matches", async () => {
    const { service } = setup([recording], null);
    expect(await service.search("rock")).toMatchObject({ tracks: [], hasMore: true });
  });

  it("validates genre and pagination before requesting metadata", async () => {
    const { service, musicBrainz } = setup();
    await expect(service.search("constructor")).rejects.toMatchObject({ status: 400 });
    await expect(service.search("rock", 101)).rejects.toMatchObject({ status: 400 });
    expect(musicBrainz.searchByGenre).not.toHaveBeenCalled();
  });

  it("propagates provider failures and retries without caching the failure", async () => {
    const { service, deezer } = setup();
    deezer.getTrackByIsrc.mockRejectedValueOnce(new Error("Provider unavailable"));
    await expect(service.search("rock")).rejects.toThrow("Provider unavailable");
    expect((await service.search("rock")).tracks).toHaveLength(1);
  });
});
