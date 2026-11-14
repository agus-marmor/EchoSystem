import { afterEach, describe, expect, test, vi } from "vitest";
import { getCommunityRatings, getSurpriseTrack } from "./discovery-api";

afterEach(() => vi.unstubAllGlobals());

describe("community discovery api", () => {
  test("loads ratings for multiple songs in one request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ratings: { "123": { count: 2, average: 4, score: 80 } } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getCommunityRatings(["123", "123"]);

    expect(result["123"].score).toBe(80);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toContain("trackIds=123");
  });

  test("does not claim a song is undiscovered without backend verification", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ track: { trackId: "123" }, unratedOnEchoSystem: false }),
    }));

    await expect(getSurpriseTrack("indie")).rejects.toThrow("could not be verified");
  });

  test("returns a verified unrated song", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ track: { trackId: "123", title: "A song" }, unratedOnEchoSystem: true }),
    }));

    expect((await getSurpriseTrack("rock")).trackId).toBe("123");
  });
});
