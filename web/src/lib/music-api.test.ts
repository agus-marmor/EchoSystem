import { afterEach, describe, expect, test, vi } from "vitest";
import { searchSongs } from "./music-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("music search api", () => {
  test("returns tracks from deezer search", async () => {
    // mock the api response
    const tracks = [
      {
        provider: "deezer",
        trackId: "12345",
        title: "test song",
        artist: "test artist",
        album: "test album",
        artworkUrl: null,
        durationMs: 180000,
        explicit: false,
      },
    ];

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tracks,
        total: 1,
        hasMore: false,
      }),
    });

    vi.stubGlobal("fetch", fetchMock);

    // search for a song
    const result = await searchSongs("test");

    // check the response and request
    expect(result.tracks).toEqual(tracks);
    expect(result.total).toBe(1);
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toContain("/api/music/search");
    expect(url).toContain("q=test");
    expect(options.credentials).toBe("include");
  });

  test("throws an error when the api fails", async () => {
    // simulate an unsuccessful request
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      })
    );

    // make sure the error is handled
    await expect(searchSongs("test")).rejects.toThrow(
      "Could not load songs"
    );
  });
});