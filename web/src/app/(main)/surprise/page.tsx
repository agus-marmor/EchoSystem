"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import { getSurpriseTrack } from "@/lib/discovery-api";
import type { Song } from "@/types/song";

const genres = ["indie", "rock", "pop", "electronic", "hip hop", "rnb", "jazz", "metal", "latin", "classical", "folk"];

export default function SurprisePage() {
  const { data: session, isPending } = authClient.useSession();
  const [genre, setGenre] = useState("indie");
  const [track, setTrack] = useState<Song | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);

  // keep the selected genre while looking for a song without community reviews
  async function handleShuffle() {
    if (loading) return;
    setLoading(true);
    setError("");
    setTrack(null);
    setReviewOpen(false);

    try {
      setTrack(await getSurpriseTrack(genre));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not discover a song.");
    } finally {
      setLoading(false);
    }
  }

  if (isPending) return <main className="min-h-screen bg-[#0D0B12] p-10 text-[#B69AFF]">Loading...</main>;

  if (!session) {
    return <main className="flex min-h-screen items-center justify-center bg-[#0D0B12]"><Link href="/login" className="text-[#B69AFF]">Log in to play Echo Shuffle</Link></main>;
  }

  return (
    <main className="min-h-screen bg-[#0D0B12] text-[#F0EBF8]">
      <header className="border-b border-[#372B50] bg-[#181420]">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="text-xl font-bold text-[#B69AFF]">◉ EchoSystem</Link>
          <div className="flex gap-5 text-sm text-[#A39AAC]">
            <Link href="/" className="hover:text-white">Home</Link>
            <Link href="/discover" className="hover:text-white">Discover</Link>
            <Link href="/surprise" aria-current="page" className="text-[#D8FF73]">Echo Shuffle</Link>
            <Link href="/profile" className="hover:text-white">Profile</Link>
          </div>
        </nav>
      </header>

      <div className="mx-auto max-w-4xl px-5 py-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#D8FF73]">the discovery game</p>
        <h1 className="mt-3 text-4xl font-bold md:text-5xl">Find a hidden <span className="text-[#B69AFF]">frequency.</span></h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-[#A39AAC]">Pick a genre and hit shuffle. We&apos;ll find a song nobody has reviewed on EchoSystem yet.</p>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-[#A39AAC]">Be its first listener to leave a review.</p>

        <div className="mx-auto mt-10 max-w-2xl rounded-[36px] border-4 border-[#514366] bg-linear-to-b from-[#372B50] to-[#181420] p-5 shadow-[0_30px_90px_#0008] sm:p-8">
          <div className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-widest text-[#D8FF73]">
            <span>EchoSystem stereo</span><span>● ON AIR</span>
          </div>
          <div className="mt-5 grid grid-cols-[70px_minmax(0,1fr)_70px] items-center gap-3 sm:grid-cols-[130px_minmax(0,1fr)_130px]">
            <div className="aspect-square rounded-full border-12 border-[#272134] bg-[#0D0B12] shadow-[inset_0_0_0_10px_#514366] sm:border-18" aria-hidden="true" />
            <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-[#8274B5] bg-[#0D0B12] px-2 py-4 sm:min-h-40">
              <span className="text-3xl text-[#D8FF73]">♫</span>
              <p className="mt-2 text-xs font-bold uppercase tracking-widest text-[#B69AFF]">{loading ? "Searching..." : track ? "Track found" : "Ready to shuffle"}</p>
              <p className="mt-2 line-clamp-2 text-sm font-semibold">{track?.title || "A surprise is waiting"}</p>
              <p className="mt-1 line-clamp-1 text-xs text-[#A39AAC]">{track?.artist || "Choose a genre"}</p>
            </div>
            <div className="aspect-square rounded-full border-12 border-[#272134] bg-[#0D0B12] shadow-[inset_0_0_0_10px_#514366] sm:border-18" aria-hidden="true" />
          </div>
          <div className="mt-7 flex flex-wrap items-end justify-center gap-3">
            <div className="text-left">
              <label htmlFor="shuffle-genre" className="mb-2 block text-xs text-[#A39AAC]">Choose your genre</label>
              <select id="shuffle-genre" value={genre} onChange={(event) => setGenre(event.target.value)} className="rounded-xl border border-[#8274B5] bg-[#272134] px-4 py-3 text-sm text-white">
                {genres.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <button type="button" disabled={loading} onClick={() => void handleShuffle()} className="rounded-xl bg-[#D8FF73] px-7 py-3 font-bold text-[#0D0B12] hover:bg-[#B69AFF] disabled:opacity-50">{loading ? "Shuffling..." : "▶ Surprise me"}</button>
          </div>
          <div className="mt-6 flex items-center justify-center gap-2" aria-hidden="true">
            {Array.from({ length: 20 }, (_, index) => <span key={index} className="h-1 w-2 rounded-full bg-[#8274B5]" />)}
          </div>
        </div>

        {error && <p role="alert" className="mx-auto mt-6 max-w-xl rounded-xl border border-[#FF719E]/40 bg-[#FF719E]/10 p-4 text-sm text-[#FF719E]">{error}</p>}

        {track && (
          <section className="mx-auto mt-7 max-w-2xl rounded-3xl border border-[#514366] bg-[#181420] p-6 text-left">
            <div className="flex gap-4">
              {track.artworkUrl ? <div role="img" aria-label={`${track.title} artwork`} style={{ backgroundImage: `url(${JSON.stringify(track.artworkUrl)})` }} className="h-24 w-24 shrink-0 rounded-xl bg-cover bg-center" /> : <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[#372B50] text-3xl">♫</div>}
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[#D8FF73]">◉ Not discovered yet</span>
                <h2 className="mt-2 truncate text-xl font-bold">{track.title}</h2>
                <p className="truncate text-sm text-[#A39AAC]">{track.artist} · {track.album}</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#A39AAC]">Unreviewed on EchoSystem when selected. Other people may review it afterward.</p>
            <button type="button" onClick={() => setReviewOpen((value) => !value)} className="mt-5 rounded-xl bg-[#B69AFF] px-5 py-3 text-sm font-semibold text-[#0D0B12] hover:bg-[#D8FF73]">{reviewOpen ? "Hide review" : "Be the first to review"}</button>
            {reviewOpen && <div className="mt-5"><ReviewComposer key={track.trackId} initialSong={track} onCreated={() => { setReviewOpen(false); setTrack(null); }} /></div>}
          </section>
        )}
      </div>
    </main>
  );
}
