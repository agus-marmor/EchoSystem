"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import { getCommunityRatings, type CommunityRating } from "@/lib/discovery-api";
import { DEFAULT_GENRE, GENRES, type Genre } from "@/lib/genres";
import type { MusicSearchResponse, Song } from "@/types/song";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// Explore tracks by genre with real EchoSystem review aggregates.
// These are search matches, not a claim that saved reviews contain genre labels.
export default function GenreReviewExplorer() {
  const { data: session } = authClient.useSession();
  const [genre, setGenre] = useState<Genre>(DEFAULT_GENRE);
  const [songs, setSongs] = useState<Song[]>([]);
  const [ratings, setRatings] = useState<Record<string, CommunityRating>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ q: genre, page: "1", limit: "10" });
        const response = await fetch(`${apiURL}/api/music/search?${params}`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Could not find tracks for this genre.");
        const results: MusicSearchResponse = await response.json();
        const tracks = results.tracks.slice(0, 6);
        const scores = tracks.length
          ? await getCommunityRatings(tracks.map((song) => song.trackId), controller.signal)
          : {};
        if (controller.signal.aborted) return;
        setSongs(tracks);
        setRatings(scores);
      } catch (err) {
        if (controller.signal.aborted) return;
        setSongs([]);
        setRatings({});
        setError(err instanceof Error ? err.message : "Could not explore this genre.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [genre, refresh]);

  return (
    <section aria-label="Genre discovery and community scores" className="min-w-0 w-full max-w-full overflow-hidden rounded-3xl border border-[#372B50] bg-[#181420] p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Explore by genre</p>
      <h2 className="mt-2 break-words text-lg font-bold leading-snug text-[#F0EBF8] sm:text-xl">Find your next <span className="text-[#B69AFF]">frequency.</span></h2>
      <p className="mt-2 text-sm leading-6 text-[#A39AAC]">Search genre-inspired tracks and see their EchoSystem community ratings.</p>
      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Choose genre">
        {GENRES.map((item) => (
          <button key={item.value} type="button" aria-pressed={genre === item.value} onClick={() => setGenre(item.value)}
            className={`max-w-full rounded-full border px-2.5 py-1.5 text-xs font-semibold transition ${genre === item.value ? "border-[#D8FF73] bg-[#D8FF73]/10 text-[#D8FF73]" : "border-[#514366] bg-[#272134] text-[#A39AAC] hover:border-[#B69AFF]"}`}>
            {item.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-[#FF719E]">{error}</p>}
      {loading ? <p className="mt-5 text-sm text-[#A39AAC]">Finding tracks...</p> : (
        <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5">
          {songs.map((song) => {
            const score = ratings[song.trackId];
            return (
              <div key={song.trackId} className="min-w-0 w-full max-w-full overflow-hidden rounded-2xl border border-[#514366] bg-[#272134] p-3">
                <p className="min-w-0 truncate text-sm font-semibold text-[#F0EBF8]">{song.title}</p>
                <p className="mt-1 min-w-0 truncate text-xs text-[#A39AAC]">{song.artist}</p>
                <p className="mt-3 text-xs text-[#D8FF73]">{score?.count ? `${score.average?.toFixed(1)} / 5 · ${score.count} reviews` : "Not reviewed on EchoSystem yet"}</p>
                {session?.user ? (
                  <button type="button" onClick={() => setSelectedSong(song)} className="mt-3 text-xs font-semibold text-[#B69AFF] hover:underline">+ Review this track</button>
                ) : (
                  <Link href="/login" className="mt-3 inline-block text-xs font-semibold text-[#B69AFF] hover:underline">Log in to review</Link>
                )}
              </div>
            );
          })}
          {!songs.length && !error && <p className="text-sm text-[#A39AAC]">No tracks found for this genre.</p>}
        </div>
      )}
      {selectedSong && session?.user && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Write a genre-discovered review">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#514366] bg-[#181420] p-4">
            <ReviewComposer key={selectedSong.trackId} initialSong={selectedSong} onClose={() => setSelectedSong(null)} onCreated={() => { setSelectedSong(null); setRefresh((v) => v + 1); }} />
          </div>
        </div>
      )}
    </section>
  );
}
