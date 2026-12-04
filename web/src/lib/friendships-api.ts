import type { ReviewAuthor } from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export type Friendship = {
  _id: string;
  requesterId: string;
  recipientId: string;
  updatedAt?: string;
  status: "pending" | "accepted" | "rejected";
  requester: ReviewAuthor | null;
  recipient: ReviewAuthor | null;
};

type FriendshipList = { friendships: Friendship[]; hasMore: boolean };

// use the current session for all friendship requests
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiURL}${path}`, { credentials: "include", ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.error === "string" ? body.error : "Could not complete the request.");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function getMyProfile(signal?: AbortSignal) {
  return request<{ profile: ReviewAuthor }>("/api/profile/me", { signal });
}

export async function searchProfiles(q: string, signal?: AbortSignal) {
  return request<{ profiles: ReviewAuthor[] }>(`/api/profile/search?${new URLSearchParams({ q })}`, { signal });
}

export async function getFriendships(status: Friendship["status"], direction?: "incoming" | "outgoing", signal?: AbortSignal) {
  const friendships: Friendship[] = [];
  for (let page = 1; page <= 1000; page++) {
    const params = new URLSearchParams({ status, page: String(page), limit: "25" });
    if (direction) params.set("direction", direction);
    const result = await request<FriendshipList>(`/api/friendships?${params}`, { signal });
    friendships.push(...result.friendships);
    if (!result.hasMore) break;
  }
  return friendships;
}

export async function sendFriendRequest(recipientId: string) {
  return request<{ friendship: Friendship }>("/api/friendships", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipientId }),
  });
}

export async function respondToRequest(id: string, status: "accepted" | "rejected") {
  return request<{ friendship: Friendship }>(`/api/friendships/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export async function removeFriendship(id: string) {
  return request<void>(`/api/friendships/${id}`, { method: "DELETE" });
}
