import { describe, expect, it, vi } from "vitest";
import { createMusicBrainzService } from "../../services/musicbrainz.js";

const response = () => ({
  ok: true,
  status: 200,
  json: async () => ({ count: 0, recordings: [] }),
});

describe("MusicBrainz recording search", () => {
  it("uses recording tags, pagination and an identifying User-Agent", async () => {
    const fetchImpl = vi.fn(async () => response());
    const service = createMusicBrainzService({ fetchImpl });
    await service.searchByGenre("rnb", 2, 10);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url.searchParams.get("query")).toBe('tag:"rhythm and blues"');
    expect(url.searchParams.get("offset")).toBe("10");
    expect(options.headers["User-Agent"]).toContain("echosystem.social");
  });

  it("shares concurrent requests and caches empty results until expiry", async () => {
    let time = 0;
    const fetchImpl = vi.fn(async () => response());
    const service = createMusicBrainzService({
      fetchImpl, now: () => time, acquire: async () => {}, cacheTtlMs: 100,
    });
    await Promise.all([service.searchByGenre("rock"), service.searchByGenre("rock")]);
    await service.searchByGenre("rock");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    time = 101;
    await service.searchByGenre("rock");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("queries exact ISRCs and rejects query syntax supplied as input", async () => {
    const fetchImpl = vi.fn(async () => response());
    const service = createMusicBrainzService({ fetchImpl });
    await service.findByIsrc("USABC1200001");
    expect(fetchImpl.mock.calls[0][0].searchParams.get("query")).toBe("isrc:USABC1200001");
    expect(() => service.findByIsrc("USABC1200001 OR rock")).toThrow("Invalid ISRC");
    expect(() => service.searchByGenre('rock" OR *:*')).toThrow("supported genre");
    expect(() => service.searchByGenre("rock", 0)).toThrow("pagination");
  });

  it("does not cache failures and can retry after upstream throttling", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce(response());
    const service = createMusicBrainzService({ fetchImpl, acquire: async () => {}, sleep: async () => {} });
    await expect(service.searchByGenre("rock")).rejects.toMatchObject({ status: 503 });
    await expect(service.searchByGenre("rock")).resolves.toEqual({ count: 0, recordings: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("backs off after a transient refusal and respects Retry-After", async () => {
    const sleep = vi.fn(async () => {});
    const acquire = vi.fn(async () => {});
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers({ "Retry-After": "7" }) })
      .mockResolvedValueOnce(response());
    const service = createMusicBrainzService({ fetchImpl, acquire, sleep });
    await expect(service.searchByGenre("rock")).resolves.toEqual({ count: 0, recordings: [] });
    expect(sleep).toHaveBeenCalledExactlyOnceWith(7000);
    expect(acquire).toHaveBeenCalledTimes(2);
  });

  it("surfaces a long retry delay without retrying prematurely", async () => {
    const sleep = vi.fn(async () => {});
    const fetchImpl = vi.fn(async () => ({
      ok: false, status: 429, headers: new Headers({ "Retry-After": "120" }),
    }));
    const service = createMusicBrainzService({ fetchImpl, sleep });
    await expect(service.searchByGenre("rock")).rejects.toMatchObject({ status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("rejects malformed upstream data", async () => {
    const service = createMusicBrainzService({
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    });
    await expect(service.searchByGenre("rock")).rejects.toMatchObject({ status: 502 });
  });
});
