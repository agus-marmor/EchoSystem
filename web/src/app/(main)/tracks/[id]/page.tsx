"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import ReviewCard from "@/components/reviews/ReviewCard";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import { getSongReviews } from "@/lib/reviews-api";
import { getCommunityRatings, type CommunityRating } from "@/lib/discovery-api";
import type { Song } from "@/types/song";
import type { Review } from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
type TrackDetails = { song: Song; externalUrl: string };

export default function TrackPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl px-5 py-8 text-[#A39AAC]">Loading track...</main>}>
      <TrackRoute />
    </Suspense>
  );
}

// read the track id inside the suspense boundary
function TrackRoute() {
  const { id } = useParams<{ id: string }>();
  return <TrackContent key={id} id={id} />;
}

function TrackContent({ id }: { id: string }) {
  const { data: session } = authClient.useSession();
  const [track, setTrack] = useState<TrackDetails | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState<CommunityRating | null>(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [composer, setComposer] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const response = await fetch(`${apiURL}/api/tracks/${encodeURIComponent(id)}`, { signal });
      if (!response.ok) throw new Error("Could not load this track.");
      const data: TrackDetails = await response.json();
      const [result, ratings] = await Promise.all([getSongReviews(id, 1, signal), getCommunityRatings([id], signal)]);
      if (signal.aborted) return;
      setTrack(data); setReviews(result.reviews); setRating(ratings[id] ?? null); setPage(1); setMore(result.hasMore); setError("");
    }
    void load().catch((err: unknown) => { if (!signal.aborted) setError(err instanceof Error ? err.message : "Could not load track."); });
    return () => controller.abort();
  }, [id, refresh]);
  async function loadMore() {
    setBusy(true);
    try { const result = await getSongReviews(id, page + 1); setReviews((old) => [...old, ...result.reviews.filter((review) => !old.some((item) => item._id === review._id))]); setPage(result.page); setMore(result.hasMore); }
    catch { setError("Could not load more reviews."); } finally { setBusy(false); }
  }
  return <main className="mx-auto w-full max-w-5xl px-5 py-8 text-[#F0EBF8] sm:px-8">
    <Link href="/discover" className="text-sm text-[#B69AFF]">← Discover</Link>
    {error && <p role="alert" className="mt-4 text-sm text-[#FF719E]">{error}</p>}
    {!track && !error && <p className="mt-5 text-[#A39AAC]">Loading track...</p>}
    {track && <>
      <header className="mt-5 flex flex-wrap items-center gap-6 border-b border-[#372B50] pb-7">
        <div role="img" aria-label="Album artwork" className="h-36 w-36 shrink-0 rounded-xl bg-[#372B50] bg-cover bg-center" style={{ backgroundImage: track.song.artworkUrl ? `url(${JSON.stringify(track.song.artworkUrl)})` : undefined }} />
        <div className="min-w-0 flex-1"><h1 className="break-words text-3xl font-semibold">{track.song.title}</h1><p className="mt-2 text-[#A39AAC]">{track.song.artist} · {track.song.album}</p><p className="mt-3 text-[#D8FF73]">{rating?.count ? `★ ${rating.average?.toFixed(1)} / 5 · ${rating.count} reviews` : "Not reviewed yet"}</p><div className="mt-4 flex flex-wrap gap-4 text-sm">{session ? <button type="button" onClick={() => setComposer(!composer)} className="rounded-lg bg-[#B69AFF] px-4 py-2 font-semibold text-[#0D0B12]">Write a review</button> : <Link href="/login" className="text-[#B69AFF]">Log in to review</Link>}<a href={track.externalUrl} target="_blank" rel="noreferrer" className="py-2 text-[#B69AFF]">Listen on Deezer ↗</a></div></div>
      </header>
      {composer && <div className="mt-5"><ReviewComposer initialSong={track.song} onClose={() => setComposer(false)} onCreated={() => { setComposer(false); setRefresh((n) => n + 1); }} /></div>}
      <div className="mt-6 w-full min-w-0">
        <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#372B50] bg-[#181420]"><h2 className="border-b border-[#372B50] p-5 font-semibold">Community reviews</h2>{reviews.map((review) => <ReviewCard key={review._id} review={review} />)}{!reviews.length && <p className="p-5 text-sm text-[#A39AAC]">No reviews yet.</p>}{more && <button type="button" disabled={busy} onClick={() => void loadMore()} className="w-full p-4 text-sm text-[#B69AFF]">Load more</button>}</section>
      </div>
    </>}
  </main>;
}
