import { API_URL, authClient } from "./auth-client";

async function request(path, { method = "GET", body, cookie, signal } = {}) {
  const headers = { Accept: "application/json" };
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

  return response.json();
}

export function searchSongs(query, page, signal) {
  const params = new URLSearchParams({
    q: query,
    page: String(page),
    limit: "10",
  });
  return request(`/api/music/search?${params.toString()}`, { signal });
}

export async function loadAccount(signal) {
  const cookie = await authClient.getCookie();
  const options = { cookie, signal };
  const { user } = await request("/api/me", options);

  try {
    const { profile } = await request("/api/profile/me", options);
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
