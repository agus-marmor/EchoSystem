
export type Song = {
  provider: string;
  trackId: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  durationMs: number;
  explicit: boolean;
};

type SearchResult = {
  tracks: Song[];
  total: number;
  hasMore: boolean;
};

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// get songs through the express backend
export async function searchSongs(query: string): Promise<SearchResult> {
  const url = new URL("/api/music/search", apiUrl);

  url.searchParams.set("q", query.trim());
  url.searchParams.set("limit", "10");

  const response = await fetch(url.toString(), {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Could not load songs");
  }

  return response.json();
}
