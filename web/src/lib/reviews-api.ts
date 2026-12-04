import type {
  CommentListResponse,
  CreateReviewInput,
  Review,
  ReviewComment,
  ReviewLikeResponse,
  ReviewListResponse,
} from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// send session cookies with each request and preserve backend errors
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiURL}${path}`, {
    credentials: "include",
    ...options,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = body?.error;
    const message = typeof error === "string"
      ? error
      : error?.message || "Could not complete the request.";

    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

// load chronological community reviews with song and author information
export async function getCommunityFeed(page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  return request<ReviewListResponse>(`/api/feed?${params}`, { signal });
}

export async function getFriendsFeed(page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ scope: "friends", page: String(page), limit: "20" });
  return request<ReviewListResponse>(`/api/feed?${params}`, { signal });
}

export async function getProfileReviews(profileId: string, page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ profileId, page: String(page), limit: "10" });
  return request<ReviewListResponse>(`/api/reviews?${params}`, { signal });
}

export async function getSongReviews(trackId: string, page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ provider: "deezer", trackId, page: String(page), limit: "10" });
  return request<ReviewListResponse>(`/api/reviews?${params}`, { signal });
}

export async function createReview(input: CreateReviewInput) {
  return request<{ review: Review }>("/api/reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function updateReview(reviewId: string, changes: { rating?: number; text?: string }) {
  return request<{ review: Review }>(`/api/reviews/${reviewId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export async function deleteReview(reviewId: string) {
  return request<void>(`/api/reviews/${reviewId}`, { method: "DELETE" });
}

export async function getReviewLikes(reviewId: string, signal?: AbortSignal) {
  return request<ReviewLikeResponse>(`/api/reviews/${reviewId}/likes`, { signal });
}

export async function setReviewLike(reviewId: string, liked: boolean) {
  return request<ReviewLikeResponse>(`/api/reviews/${reviewId}/like`, {
    method: liked ? "PUT" : "DELETE",
  });
}

export async function getReviewComments(reviewId: string, page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), limit: "10" });
  return request<CommentListResponse>(`/api/reviews/${reviewId}/comments?${params}`, { signal });
}

export async function createReviewComment(reviewId: string, text: string) {
  return request<{ comment: ReviewComment }>(`/api/reviews/${reviewId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export async function updateReviewComment(reviewId: string, commentId: string, text: string) {
  return request<{ comment: ReviewComment }>(`/api/reviews/${reviewId}/comments/${commentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export async function deleteReviewComment(reviewId: string, commentId: string) {
  return request<void>(`/api/reviews/${reviewId}/comments/${commentId}`, { method: "DELETE" });
}
