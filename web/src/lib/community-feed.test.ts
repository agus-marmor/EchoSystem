import { afterEach, describe, expect, test, vi } from "vitest";
import { getCommunityFeed } from "./reviews-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("community feed api", () => {
  test("loads reviews with the song and author data", async () => {
    // use a sample api response without starting the backend
    const reviews = [{
      _id: "review1",
      rating: 5,
      text: "love this track",
      author: { displayName: "listener" },
      song: { title: "sample song", artist: { name: "sample artist" } },
    }];

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ reviews, page: 2, pageSize: 20, total: 25, hasMore: false }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getCommunityFeed(2);
    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toContain("/api/feed?page=2&limit=20");
    expect(options.credentials).toBe("include");
    expect(result.reviews[0].song?.title).toBe("sample song");
    expect(result.reviews[0].author?.displayName).toBe("listener");
  });

  test("shows an api error when the feed is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Feed unavailable" }),
    }));

    await expect(getCommunityFeed()).rejects.toThrow("Feed unavailable");
  });
});
