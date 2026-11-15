// Keep the supported values in sync with api/routes/music-discovery.js.
// Genre selection uses the team's existing Deezer keyword search, not a genre ID lookup.
export const GENRES = [
  { value: "indie", label: "Indie" },
  { value: "rock", label: "Rock" },
  { value: "pop", label: "Pop" },
  { value: "electronic", label: "Electronic" },
  { value: "hip hop", label: "Hip-hop" },
  { value: "rnb", label: "R&B" },
  { value: "jazz", label: "Jazz" },
  { value: "metal", label: "Metal" },
  { value: "latin", label: "Latin" },
  { value: "classical", label: "Classical" },
  { value: "folk", label: "Folk" },
] as const;

export type Genre = (typeof GENRES)[number]["value"];
export const DEFAULT_GENRE: Genre = "indie";
