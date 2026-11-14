import type { Song } from "@/types/song";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export type CommunityRating = {
  count: number;
  average: number | null;
  score: number | null;
};

export async function getCommunityRatings(trackIds: string[], signal?: AbortSignal) {
  const ids = [...new Set(trackIds)];
  if (!ids.length) return {} as Record<string, CommunityRating>;

  const params = new URLSearchParams({ trackIds: ids.join(",") });
  const response = await fetch(`${apiURL}/api/music/ratings?${params}`, {
    credentials: "include",
    signal,
  });

  if (!response.ok) throw new Error("Could not load community ratings.");
  const data: { ratings: Record<string, CommunityRating> } = await response.json();
  return data.ratings;
}

export async function getSurpriseTrack(genre: string): Promise<Song> {
  const params = new URLSearchParams({ genre });
  const response = await fetch(`${apiURL}/api/music/surprise?${params}`, {
    credentials: "include",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.error === "string" ? data.error : "Could not find an unreviewed track.");
  }

  const data: { track: Song; unratedOnEchoSystem: boolean } = await response.json();
  if (!data.unratedOnEchoSystem) throw new Error("The selected track could not be verified.");
  return data.track;
}
