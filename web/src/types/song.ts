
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

export type MusicSearchResponse = {
  provider: string;
  query: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  tracks: Song[];
};
