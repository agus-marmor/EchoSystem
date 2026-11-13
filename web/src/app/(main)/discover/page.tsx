"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import SongCard from "@/components/songs/SongCard";
import CommunityScore from "@/components/discover/CommunityScore";
import { getCommunityRatings, type CommunityRating } from "@/lib/discovery-api";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import type { Song, MusicSearchResponse } from "@/types/song";

const genres = [
  { label: "Indie", query: "indie" },
  { label: "Electronic", query: "electronic" },
  { label: "R&B", query: "rnb" },
  { label: "Rock", query: "rock" },
  { label: "Hip-hop", query: "hip hop" },
];

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function DiscoverPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;

  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("indie");
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [reviewSong, setReviewSong] = useState<Song | null>(null);
  const [communityRatings, setCommunityRatings] = useState<Record<string, CommunityRating>>({});
  const [ratingsLoading, setRatingsLoading] = useState(false);
  const [ratingsError, setRatingsError] = useState(false);
  const [ratingVersion, setRatingVersion] = useState(0);


  // load ratings for the tracks currently on screen
  useEffect(() => {
    const ids = [...new Set(songs.map((song) => song.trackId))];
    if (!ids.length) return;

    const controller = new AbortController();

    async function loadRatings() {
      setRatingsLoading(true);
      setRatingsError(false);

      try {
        const results = await getCommunityRatings(ids, controller.signal);
        if (!controller.signal.aborted) setCommunityRatings(results);
      } catch {
        if (!controller.signal.aborted) setRatingsError(true);
      } finally {
        if (!controller.signal.aborted) setRatingsLoading(false);
      }
    }

    void loadRatings();
    return () => controller.abort();
  }, [songs, ratingVersion]);

  // search deezer tracks and handle pagination
  const searchSongs = useCallback(async (
    term: string,
    pageNumber = 1,
    signal?: AbortSignal
  ) => {
    if (pageNumber === 1) {
      setLoading(true);
      setSongs([]);
    } else {
      setLoadingMore(true);
    }

    setError("");

    try {
      const params = new URLSearchParams({
        q: term,
        page: String(pageNumber),
        limit: "10",
      });

      const response = await fetch(
        `${apiURL}/api/music/search?${params.toString()}`,
        { credentials: "include", signal }
      );

      if (!response.ok) throw new Error("Music search is unavailable.");

      const data: MusicSearchResponse = await response.json();
      if (signal?.aborted) return;

      setSongs((previous) =>
        pageNumber === 1
          ? data.tracks
          : [
              ...previous,
              ...data.tracks.filter(
                (track) => !previous.some((old) => old.trackId === track.trackId)
              ),
            ]
      );

      setActiveQuery(term);
      setPage(pageNumber);
      setHasMore(data.hasMore);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof Error ? err.message : "Could not load music.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  // load the initial results when the user signs in
  useEffect(() => {
    if (!userId) return;

    const controller = new AbortController();

    async function loadInitialSongs() {
      try {
        const params = new URLSearchParams({
          q: "indie",
          page: "1",
          limit: "10",
        });
        const response = await fetch(
          `${apiURL}/api/music/search?${params.toString()}`,
          {
            credentials: "include",
            signal: controller.signal,
          }
        );
        if (!response.ok) {
          throw new Error("Music search is unavailable.");
        }
        const data: MusicSearchResponse = await response.json();
        if (controller.signal.aborted) return;
        setSongs(data.tracks);
        setActiveQuery("indie");
        setPage(1);
        setHasMore(data.hasMore);
        setError("");
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load music."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadInitialSongs();
    return () => controller.abort();
  }, [userId]);

  // use the saved profile information instead of auth defaults
  useEffect(() => {
    if (!userId) return;

    const controller = new AbortController();

    async function loadProfile() {
      try {
        const response = await fetch(`${apiURL}/api/profile/me`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data: {
          profile?: { avatarUrl?: string; displayName?: string };
        } = await response.json();
        if (controller.signal.aborted) return;
        setAvatarUrl(data.profile?.avatarUrl || null);
        setProfileName(data.profile?.displayName || null);
      } catch {
        // keep the initial as fallback if the profile request fails
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [userId]);

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const term = query.trim();
    if (term) void searchSongs(term);
  }

  function chooseGenre(term: string) {
    setQuery(term);
    void searchSongs(term);
  }

  async function handleLogout() {
    setLoggingOut(true);

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || "Could not log out");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Could not log out");
    } finally {
      setLoggingOut(false);
    }
  }

  if (isPending) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D0B12]">
        <p className="animate-pulse text-[#B69AFF]">Loading your frequency...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-3xl border border-[#372B50] bg-[#181420] p-10 text-center">
          <div className="mb-4 text-4xl text-[#D8FF73]">◉</div>
          <h1 className="text-4xl font-bold text-[#B69AFF]">EchoSystem</h1>
          <p className="my-6 text-[#A39AAC]">Discover music worth sharing. Your frequency starts here.</p>
          <Link href="/login" className="auth-button inline-block">Get started</Link>
        </div>
      </main>
    );
  }

  const displayName = profileName || session.user.name || "Listener";
  const initial = displayName.charAt(0).toUpperCase();

  const profileAvatar = (size: string) => (
    <span
      className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#8274B5] bg-[#372B50] font-semibold text-[#D8FF73]`}
    >
      {avatarUrl ? (
        <span
          className="h-full w-full bg-cover bg-center"
          role="img"
          aria-label={`${displayName}'s profile picture`}
          style={{ backgroundImage: `url(${JSON.stringify(avatarUrl)})` }}
        />
      ) : initial}
    </span>
  );

  return (
    <main className="min-h-screen bg-[#0D0B12]">
      {/* navigation */}
      <header className="sticky top-0 z-30 border-b border-[#372B50] bg-[#0D0B12]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 md:px-8">
          <Link href="/" className="flex items-center gap-3 text-xl font-bold tracking-tight text-[#B69AFF]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#372B50] text-[#D8FF73]">◉</span>
            EchoSystem
          </Link>
          <nav className="hidden items-center gap-7 text-sm md:flex">
            <Link href="/" className="text-[#A39AAC] hover:text-[#F0EBF8]">Home</Link>
            <Link href="/discover" className="text-[#D8FF73]">Discover</Link>
            <Link href="/profile" className="text-[#A39AAC] hover:text-[#F0EBF8]">Profile</Link>
            <Link href="/surprise" className="rounded-full border border-[#D8FF73]/50 bg-[#D8FF73]/10 px-4 py-2 text-sm font-bold text-[#D8FF73] transition hover:bg-[#D8FF73] hover:text-[#0D0B12] hover:shadow-[0_0_20px_#D8FF7355]"><span className="mr-1">✦</span>Echo Shuffle</Link>

          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-36 truncate text-sm font-medium">{displayName}</p>
              <p className="text-xs text-[#A39AAC]">Your account</p>
            </div>
            <Link
              href="/profile"
              aria-label="View your profile"
              title="View profile"
              className="rounded-full transition hover:scale-105 hover:shadow-[0_0_16px_#B69AFF55] focus-visible:outline-2 focus-visible:outline-[#D8FF73]"
            >
              {profileAvatar("h-10 w-10")}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-xl border border-[#514366] px-3 py-2 text-xs text-[#A39AAC] transition hover:bg-[#272134] hover:text-white disabled:opacity-50"
            >
              {loggingOut ? "Leaving..." : "Log out"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 md:px-8">
        {/* hero / amp panel */}
        <section className="relative overflow-hidden rounded-[30px] border border-[#514366] bg-[#181420] p-6 md:p-10">
          <div className="pointer-events-none absolute -right-20 -top-28 h-96 w-96 rounded-full bg-[#7B2CBF]/20 blur-3xl" aria-hidden="true" />
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: "repeating-linear-gradient(90deg, transparent 0px, transparent 5px, #8274B5 6px, transparent 7px)",
              maskImage: "linear-gradient(to right, transparent, black)",
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-3xl">
            <div className="mb-5 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#D8FF73] shadow-[0_0_15px_#D8FF73]" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Your frequency is live</span>
            </div>
            <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">
              Find your next <span className="text-[#B69AFF]">obsession.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[#A39AAC] md:text-lg">
              Every song has a story. Explore artists, discover new sounds and find your people.
            </p>
            <form onSubmit={handleSearch} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-[#514366] bg-[#272134] px-4 focus-within:border-[#B69AFF]">
                <span className="text-xl text-[#B69AFF]">⌕</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search songs or artists..."
                  aria-label="Search songs or artists"
                  className="w-full bg-transparent py-4 text-sm text-[#F0EBF8] outline-none placeholder:text-[#A39AAC]"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !query.trim()}
                className="rounded-2xl bg-[#B69AFF] px-7 py-4 font-semibold text-[#0D0B12] transition hover:bg-[#D8FF73] disabled:opacity-50"
              >
                Search music
              </button>
            </form>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-2 text-xs text-[#A39AAC]">Explore:</span>
              {genres.map((genre) => (
                <button
                  key={genre.label}
                  type="button"
                  onClick={() => chooseGenre(genre.query)}
                  disabled={loading}
                  className={`rounded-full border px-4 py-2 text-xs transition disabled:opacity-60 ${
                    activeQuery === genre.query
                      ? "border-[#B69AFF] bg-[#372B50] text-[#D8FF73]"
                      : "border-[#514366] bg-[#272134] text-[#F0EBF8] hover:border-[#B69AFF]"
                  }`}
                >
                  {genre.label}
                </button>
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="relative mt-9 flex h-12 items-center justify-between gap-1 overflow-hidden border-t border-[#372B50] pt-4">
            {Array.from({ length: 64 }, (_, i) => (
              <div
                key={i}
                className={`min-w-0.5 flex-1 rounded-full ${i % 9 === 0 ? "bg-[#D8FF73]" : "bg-[#8274B5]"}`}
                style={{
                  height: `${5 + Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.19)) * 30}px`,
                  opacity: 0.45 + (i % 5) * 0.1,
                }}
              />
            ))}
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* music feed */}
          <section id="discover" className="min-w-0 scroll-mt-24">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Music discovery</p>
                <h2 className="text-2xl font-bold md:text-3xl">Discover tracks</h2>
                <p className="mt-2 text-sm text-[#A39AAC]">Results for &quot;{activeQuery}&quot;</p>
              </div>
              <div className="flex flex-wrap items-center gap-3"><Link href="/surprise" className="rounded-xl border border-[#D8FF73]/50 bg-[#D8FF73]/10 px-4 py-2 text-xs font-semibold text-[#D8FF73] hover:bg-[#D8FF73]/20">♫ Try Echo Shuffle</Link><span className="rounded-full border border-[#372B50] bg-[#181420] px-3 py-2 text-xs text-[#A39AAC]">Powered by Deezer</span></div>
            </div>
            <div className="space-y-3 rounded-3xl border border-[#372B50] bg-[#181420] p-3 sm:p-5">
              {error && (
                <div role="alert" className="rounded-xl border border-[#FF719E]/30 bg-[#FF719E]/10 p-4 text-sm text-[#FF719E]">
                  {error}
                </div>
              )}
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-[#272134]" />)}
                </div>
              ) : songs.length > 0 ? (
                <>
                  {songs.map((song, index) => (
                    <div key={`${song.provider}-${song.trackId}`} className="space-y-2">
                      <SongCard song={song} index={index} />
                      <CommunityScore rating={communityRatings[song.trackId]} loading={ratingsLoading} error={ratingsError} />
                      <button type="button" onClick={() => setReviewSong(song)} className="rounded-lg border border-[#514366] bg-[#372B50] px-4 py-2 text-xs font-semibold text-[#D8FF73] hover:border-[#B69AFF]">★ Write a review</button>
                    </div>
                  ))}
                  {hasMore && (
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void searchSongs(activeQuery, page + 1)}
                      className="mt-4 w-full rounded-xl border border-[#514366] p-3 text-sm text-[#B69AFF] transition hover:bg-[#272134] disabled:opacity-50"
                    >
                      {loadingMore ? "Loading tracks..." : "Load more tracks"}
                    </button>
                  )}
                </>
              ) : !error ? (
                <div className="py-14 text-center">
                  <div className="mb-4 text-4xl text-[#8274B5]">♫</div>
                  <p className="font-medium">No tracks found</p>
                  <p className="mt-2 text-sm text-[#A39AAC]">Try another artist or genre.</p>
                </div>
              ) : null}
            </div>
          </section>

          {/* community sidebar */}
          <aside id="community" className="space-y-5 scroll-mt-24">
            <div className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Your space</p>
              <h2 className="mt-3 text-xl font-bold">Hey, {displayName.split(" ")[0]}.</h2>
              <p className="mt-2 text-sm leading-6 text-[#A39AAC]">Welcome to your music corner. Keep exploring and build your sound.</p>
              <Link href="/profile" className="mt-5 flex items-center gap-3 rounded-2xl border border-[#514366] bg-[#272134] p-4 transition hover:border-[#B69AFF]">
                {profileAvatar("h-12 w-12 text-lg")}
                <div className="min-w-0">
                  <p className="truncate font-medium">{displayName}</p>
                  <p className="text-xs text-[#A39AAC]">View your profile</p>
                </div>
              </Link>
            </div>
            <div className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xl font-bold">Your circle</h2>
                <span className="text-xl text-[#B69AFF]">♡</span>
              </div>
              <p className="text-sm leading-6 text-[#A39AAC]">Follow friends, exchange music recommendations and discover what everyone is listening to.</p>
              <div className="mt-5 rounded-xl border border-dashed border-[#514366] bg-[#272134]/50 p-4 text-center">
                <p className="text-2xl text-[#B69AFF]">♫</p>
                <p className="mt-2 text-sm font-medium">Social features coming soon</p>
                <p className="mt-1 text-xs text-[#A39AAC]">Friend activity and reviews will appear here when available.</p>
              </div>
            </div>
            <div className="rounded-3xl border border-[#514366] bg-linear-to-br from-[#372B50] to-[#181420] p-6">
              <span className="text-2xl text-[#D8FF73]">★</span>
              <h2 className="mt-3 text-xl font-bold">Every opinion matters.</h2>
              <p className="mt-2 text-sm leading-6 text-[#A39AAC]">Song ratings and reviews are part of the EchoSystem experience.</p>
              <p className="mt-4 text-xs font-medium uppercase tracking-widest text-[#B69AFF]">Community features in progress</p>
            </div>
          </aside>
        </div>

        <footer className="flex flex-wrap justify-between gap-3 border-t border-[#372B50] py-6 text-xs text-[#A39AAC]">
          <span>© 2026 EchoSystem</span>
          <span>Find your frequency.</span>
        </footer>
      </div>
      {reviewSong && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="Write a song review">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#514366] bg-[#181420] p-4">
            <ReviewComposer initialSong={reviewSong} onClose={() => setReviewSong(null)} onCreated={() => { setReviewSong(null); setRatingVersion((value) => value + 1); }} />
          </div>
        </div>
      )}
    </main>
  );
}
