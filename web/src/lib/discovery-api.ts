import type { Song } from "@/types/song";
import type { Genre } from "@/lib/genres";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export type CommunityRating = {
  count: number;
  average: number | null;
  score: number | null;
};

export async function getCommunityRatings(trackIds: string[], signal?: AbortSignal) {
  const ids = [...new Set(trackIds)];
  if (!ids.length) return {} as Record<string, CommunityRating>;

  // the backend accepts up to 25 tracks at a time
  if (ids.length > 25) {
    const results: Record<string, CommunityRating> = {};
    for (let i = 0; i < ids.length; i += 25) {
      Object.assign(results, await getCommunityRatings(ids.slice(i, i + 25), signal));
    }
    return results;
  }

  const params = new URLSearchParams({ trackIds: ids.join(",") });
  const response = await fetch(`${apiURL}/api/music/ratings?${params}`, {
    credentials: "include",
    signal,
  });

  if (!response.ok) throw new Error("Could not load community ratings.");
  const data: { ratings: Record<string, CommunityRating> } = await response.json();
  return data.ratings;
}

export type GenreDiscoveryResponse = {
  genre: Genre;
  page: number;
  pageSize: number;
  recordingTotal: number;
  hasMore: boolean;
  tracks: Song[];
};

// use verified genre matches instead of deezer keyword results
export async function getGenreTracks(genre: Genre, page = 1, signal?: AbortSignal): Promise<GenreDiscoveryResponse> {
  const params = new URLSearchParams({ genre, page: String(page) });
  const response = await fetch(`${apiURL}/api/music/discover?${params}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.error === "string" ? data.error : "Could not load genre tracks.");
  }
  const data: GenreDiscoveryResponse = await response.json();
  return { ...data, hasMore: data.hasMore && page < 100 };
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
