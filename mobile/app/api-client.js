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

export function getFriendsFeed(page, signal) {
  return sessionRequest(`/api/feed?scope=friends&page=${page}&limit=20`, { signal });
}

export function getPublicProfile(profileId, signal) {
  return request(`/api/public-profiles/${encodeURIComponent(profileId)}`, { signal });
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

async function sessionRequest(path, options) {
  const cookie = await authClient.getCookie();
  return request(path, { ...options, cookie });
}

export async function getFriendships(status, direction, signal) {
  const friendships = [];
  for (let page = 1; page <= 1000; page++) {
    const params = new URLSearchParams({ status, page: String(page), limit: "25" });
    if (direction) params.set("direction", direction);
    const result = await sessionRequest(`/api/friendships?${params}`, { signal });
    friendships.push(...result.friendships);
    if (!result.hasMore) break;
  }
  return friendships;
}

export function searchProfiles(query, signal) {
  const params = new URLSearchParams({ q: query });
  return sessionRequest(`/api/profile/search?${params}`, { signal });
}

export function sendFriendRequest(recipientId, signal) {
  return sessionRequest("/api/friendships", {
    method: "POST", body: { recipientId }, signal,
  });
}

export function respondToFriendRequest(id, status, signal) {
  return sessionRequest(`/api/friendships/${encodeURIComponent(id)}`, {
    method: "PATCH", body: { status }, signal,
  });
}

export function removeFriendship(id, signal) {
  return sessionRequest(`/api/friendships/${encodeURIComponent(id)}`, { method: "DELETE", signal });
}

export function createReview(input, signal) {
  return sessionRequest("/api/reviews", { method: "POST", body: input, signal });
}

export function updateReview(reviewId, changes, signal) {
  return sessionRequest(`/api/reviews/${encodeURIComponent(reviewId)}`, {
    method: "PATCH", body: changes, signal,
  });
}

export function deleteReview(reviewId, signal) {
  return sessionRequest(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE", signal });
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

export function createReviewComment(reviewId, text, signal) {
  return sessionRequest(`/api/reviews/${encodeURIComponent(reviewId)}/comments`, {
    method: "POST",
    body: { text },
    signal,
  });
}

function commentPath(reviewId, commentId) {
  return `/api/reviews/${encodeURIComponent(reviewId)}/comments/${encodeURIComponent(commentId)}`;
}

export function updateReviewComment(reviewId, commentId, text, signal) {
  return sessionRequest(commentPath(reviewId, commentId), { method: "PATCH", body: { text }, signal });
}

export function deleteReviewComment(reviewId, commentId, signal) {
  return sessionRequest(commentPath(reviewId, commentId), { method: "DELETE", signal });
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
