import { afterEach, describe, expect, test, vi } from "vitest";
import { createReview, createReviewComment, deleteReview, getProfileReviews } from "./reviews-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("review api requests", () => {
  test("loads reviews for the selected profile", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ reviews: [], page: 1, pageSize: 10, total: 0, hasMore: false }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getProfileReviews("abc123");
    const [url, options] = fetchMock.mock.calls[0];

    expect(result.reviews).toEqual([]);
    expect(url).toContain("profileId=abc123");
    expect(options.credentials).toBe("include");
  });

  test("publishes a review with the song id and rating", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ review: { _id: "review123" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await createReview({ provider: "deezer", trackId: "123", rating: 4.25, text: "great song" });
    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toContain("/api/reviews");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body).rating).toBe(4.25);
  });

  test("sends a comment to the correct review", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ comment: { _id: "comment123" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await createReviewComment("review123", "i agree");
    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toContain("/api/reviews/review123/comments");
    expect(JSON.parse(options.body)).toEqual({ text: "i agree" });
  });

  test("deletes a review without expecting a response body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 204 }));
    await expect(deleteReview("review123")).resolves.toBeUndefined();
  });

  test("shows the backend error when a review already exists", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: "You have already reviewed this song" }),
    }));

    await expect(createReview({ provider: "deezer", trackId: "123", rating: 4, text: "again" }))
      .rejects.toThrow("You have already reviewed this song");
  });
});
