import { API_URL, authClient } from "./auth-client";

async function request(path, { method = "GET", body, cookie, signal, extraHeaders } = {}) {
  const headers = { Accept: "application/json", ...extraHeaders };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    credentials: "omit",
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = typeof data?.error === "string"
      ? data.error
      : data?.error?.message;
    const error = new Error(detail || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return response.status === 204 ? undefined : response.json();
}

export function searchSongs(query, page, signal) {
  const params = new URLSearchParams({
    q: query,
    page: String(page),
    limit: "10",
  });
  return request(`/api/music/search?${params.toString()}`, { signal });
}

export function getCommunityFeed(page, signal) {
  return request(`/api/feed?page=${page}&limit=20`, { signal });
}

export async function getCommunityRatings(trackIds, signal) {
  const ratings = {};
  const ids = [...new Set(trackIds)];

  for (let offset = 0; offset < ids.length; offset += 25) {
    const params = new URLSearchParams({ trackIds: ids.slice(offset, offset + 25).join(",") });
    const result = await request(`/api/music/ratings?${params}`, { signal });
    Object.assign(ratings, result.ratings);
  }

  return ratings;
}

export async function getSurpriseTrack(genre, signal) {
  const params = new URLSearchParams({ genre });
  const { track, unratedOnEchoSystem } = await request(`/api/music/surprise?${params}`, { signal });
  return unratedOnEchoSystem === true ? track ?? null : null;
}

export function getProfileReviews(profileId, page, signal) {
  const params = new URLSearchParams({
    profileId,
    page: String(page),
    limit: "10",
  });
  return request(`/api/reviews?${params.toString()}`, { signal });
}

export async function createReview(input, signal) {
  const cookie = await authClient.getCookie();
  return request("/api/reviews", {
    method: "POST",
    body: input,
    cookie,
    signal,
  });
}

export async function getReviewLikes(reviewId, signal) {
  const cookie = await authClient.getCookie();
  return request(`/api/reviews/${encodeURIComponent(reviewId)}/likes`, {
    cookie,
    signal,
  });
}

export async function setReviewLike(reviewId, liked, signal) {
  const cookie = await authClient.getCookie();
  return request(`/api/reviews/${encodeURIComponent(reviewId)}/like`, {
    method: liked ? "PUT" : "DELETE",
    cookie,
    signal,
  });
}

export function getReviewComments(reviewId, page, signal) {
  const params = new URLSearchParams({ page: String(page), limit: "10" });
  return request(`/api/reviews/${encodeURIComponent(reviewId)}/comments?${params}`, { signal });
}

export async function createReviewComment(reviewId, text, signal) {
  const cookie = await authClient.getCookie();
  return request(`/api/reviews/${encodeURIComponent(reviewId)}/comments`, {
    method: "POST",
    body: { text },
    cookie,
    signal,
  });
}

export async function loadAccount(signal) {
  const cookie = await authClient.getCookie();
  const options = { cookie, signal };
  const { user } = await request("/api/me", options);

  try {
    const { profile } = await request("/api/profile/me", {
      ...options,
      extraHeaders: { "Cache-Control": "no-cache" },
    });
    return { user, profile };
  } catch (error) {
    if (error.status === 404) return { user, profile: null };
    throw error;
  }
}

export async function saveProfile(fields, signal) {
  const cookie = await authClient.getCookie();
  return request("/api/profile/me", {
    method: "PATCH",
    body: fields,
    cookie,
    signal,
  });
}
