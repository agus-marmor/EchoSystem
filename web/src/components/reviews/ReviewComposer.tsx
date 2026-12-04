"use client";

import { useState } from "react";
import StarRating from "@/components/reviews/StarRating";
import { createReview } from "@/lib/reviews-api";
import { searchSongs } from "@/lib/music-api";
import type { Song } from "@/types/song";
import type { Review } from "@/types/review";

type ReviewComposerProps = {
  initialSong?: Song | null;
  onCreated?: (review: Review) => void;
  onClose?: () => void;
};

export default function ReviewComposer({ initialSong = null, onCreated, onClose }: ReviewComposerProps) {
  const [selectedSong, setSelectedSong] = useState<Song | null>(initialSong);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Song[]>([]);
  const [searching, setSearching] = useState(false);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    setError("");

    try {
      const data = await searchSongs(query.trim());
      setResults(data.tracks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search tracks.");
    } finally {
      setSearching(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSong || !text.trim() || saving) return;

    setSaving(true);
    setError("");

    try {
      const { review } = await createReview({
        provider: "deezer",
        trackId: selectedSong.trackId,
        rating,
        text: text.trim(),
      });

      setText("");
      setRating(5);
      setSelectedSong(null);
      setQuery("");
      setResults([]);
      onCreated?.(review);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#514366] bg-[#211B2B] p-4 sm:p-5" aria-label="Write a review">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-[#F0EBF8]">Write a review</h2>
          <p className="mt-1 text-xs text-[#A39AAC]">Choose a track, rate it and share your thoughts.</p>
        </div>
        {onClose && <button type="button" onClick={onClose} className="text-xs text-[#B69AFF] hover:underline">Close</button>}
      </div>

      {selectedSong ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#514366] bg-[#272134] p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#F0EBF8]">♫ {selectedSong.title}</p>
            <p className="truncate text-xs text-[#A39AAC]">{selectedSong.artist}</p>
          </div>
          <button type="button" onClick={() => setSelectedSong(null)} className="shrink-0 text-xs text-[#B69AFF] hover:underline">Change song</button>
        </div>
      ) : (
        <div className="mb-4">
          <form onSubmit={(event) => void handleSearch(event)} className="flex gap-2">
            <input aria-label="Find a song to review" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a song or artist..." className="min-w-0 flex-1 rounded-xl border border-[#514366] bg-[#272134] px-3 py-2.5 text-sm text-[#F0EBF8] outline-none focus:border-[#B69AFF]" />
            <button type="submit" disabled={searching || !query.trim()} className="rounded-xl bg-[#372B50] px-4 text-sm text-[#D8FF73] disabled:opacity-50">{searching ? "Searching..." : "Search"}</button>
          </form>
          {results.length > 0 && (
            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-[#514366] bg-[#181420] p-2">
              {results.map((song) => (
                <button key={`${song.provider}-${song.trackId}`} type="button" onClick={() => { setSelectedSong(song); setResults([]); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-[#F0EBF8] hover:bg-[#372B50]">
                  <span className="block truncate">{song.title}</span>
                  <span className="block truncate text-xs text-[#A39AAC]">{song.artist}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        <div className="space-y-2">
          <span className="block text-sm text-[#A39AAC]">Your rating</span>
          <StarRating value={rating} onChange={setRating} disabled={saving} label="Your rating" />
        </div>
        <textarea aria-label="Your review" value={text} onChange={(event) => setText(event.target.value)} maxLength={5000} rows={4} placeholder="What did you think of this track?" className="w-full resize-y rounded-xl border border-[#514366] bg-[#272134] p-3 text-sm text-[#F0EBF8] outline-none placeholder:text-[#A99ACF] focus:border-[#B69AFF]" />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#A99ACF]">{text.length}/5000</span>
          <button type="submit" disabled={!selectedSong || !text.trim() || saving} className="rounded-xl bg-[#B69AFF] px-5 py-2.5 text-sm font-semibold text-[#0D0B12] hover:bg-[#D8FF73] disabled:opacity-50">{saving ? "Publishing..." : "Publish review"}</button>
        </div>
        {error && <p role="alert" className="text-sm text-[#FF719E]">{error}</p>}
      </form>
    </section>
  );
}
