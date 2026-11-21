import { describe, expect, it, vi } from "vitest";
import { createDeezerService } from "../../services/deezer.js";

const isrc = "USABC1200001";
const track = {
  id: 12345, title: "Example", duration: 200, explicit_lyrics: false,
  readable: true, isrc, link: "https://www.deezer.com/track/12345",
  artist: { id: 1, name: "Artist" }, album: { id: 2, title: "Release" },
};

function setup(body, status = 200) {
  const fetchImpl = vi.fn(async () => ({
    ok: status === 200, status, json: async () => body,
  }));
  const acquire = vi.fn(async () => {});
  return { service: createDeezerService({ fetchImpl, acquire }), fetchImpl, acquire };
}

describe("Deezer ISRC matching", () => {
  it("returns review metadata only for an exact readable ISRC match", async () => {
    const { service, fetchImpl, acquire } = setup(track);
    expect(await service.getTrackByIsrc(isrc)).toMatchObject({
      providerTrackId: "12345", isrc, title: "Example",
    });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.deezer.com/track/isrc:" + isrc);
    expect(acquire).toHaveBeenCalledTimes(1);
  });

  it.each([
    { ...track, isrc: "USABC1200002" },
    { ...track, isrc: undefined },
    { ...track, readable: false },
  ])("omits an unverified or unavailable track", async (body) => {
    expect(await setup(body).service.getTrackByIsrc(isrc)).toBeNull();
  });

  it("treats missing tracks as unmatched and propagates throttling", async () => {
    expect(await setup({ error: { code: 800 } }).service.getTrackByIsrc(isrc)).toBeNull();
    expect(await setup({}, 404).service.getTrackByIsrc(isrc)).toBeNull();
    await expect(setup({}, 429).service.getTrackByIsrc(isrc))
      .rejects.toMatchObject({ code: "DEEZER_RATE_LIMITED" });
  });

  it("rejects invalid ISRC input before fetching", async () => {
    const { service, fetchImpl } = setup(track);
    await expect(service.getTrackByIsrc("../123")).rejects.toMatchObject({ status: 400 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
