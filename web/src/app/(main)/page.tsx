"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import ReviewCard from "@/components/reviews/ReviewCard";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import { getCommunityFeed, getProfileReviews } from "@/lib/reviews-api";
import type { Review } from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Profile = {
  _id: string;
  displayName?: string;
  username?: string;
  avatarUrl?: string | null;
  bio?: string;
};

export default function HomePage() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [showComposer, setShowComposer] = useState(false);
  const [feedMode, setFeedMode] = useState<"community" | "mine">("community");

  // load community reviews independently from the current user's profile
  useEffect(() => {
    if (!userId) return;

    const controller = new AbortController();

    async function loadHome() {
      setLoading(true);
      setError("");
      setReviews([]);

      try {
        const response = await fetch(`${apiURL}/api/profile/me`, {
          credentials: "include",
          signal: controller.signal,
        });

        let currentProfile: Profile | null = null;
        if (response.ok) {
          const data: { profile: Profile } = await response.json();
          currentProfile = data.profile;
        } else if (response.status !== 404) {
          throw new Error("Could not load your profile.");
        }

        if (controller.signal.aborted) return;
        setProfile(currentProfile);

        const result = feedMode === "community"
          ? await getCommunityFeed(1, controller.signal)
          : currentProfile
            ? await getProfileReviews(currentProfile._id, 1, controller.signal)
            : { reviews: [], page: 1, hasMore: false };

        if (controller.signal.aborted) return;
        setReviews(result.reviews);
        setHasMore(result.hasMore);
        setPage(1);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load reviews.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadHome();
    return () => controller.abort();
  }, [userId, feedMode]);

  async function loadMore() {
    if (loadingMore || (feedMode === "mine" && !profile)) return;

    setLoadingMore(true);
    setError("");

    try {
      const result = feedMode === "community"
        ? await getCommunityFeed(page + 1)
        : await getProfileReviews(profile!._id, page + 1);

      setReviews((previous) => [
        ...previous,
        ...result.reviews.filter((review) => !previous.some((old) => old._id === review._id)),
      ]);
      setPage(result.page);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more reviews.");
    } finally {
      setLoadingMore(false);
    }
  }

  function handleReviewUpdated(updated: Review) {
    setReviews((previous) => previous.map((review) => review._id === updated._id ? updated : review));
  }

  function handleReviewDeleted(reviewId: string) {
    setReviews((previous) => previous.filter((review) => review._id !== reviewId));
  }

  async function handleReviewCreated() {
    setShowComposer(false);
    setError("");

    try {
      const result = feedMode === "community"
        ? await getCommunityFeed()
        : profile
          ? await getProfileReviews(profile._id)
          : { reviews: [], page: 1, hasMore: false };

      setReviews(result.reviews);
      setPage(1);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh reviews.");
    }
  }

  const visibleReviews = [...reviews]
    .filter((review) => [review.text, review.author?.displayName, review.author?.username, review.song?.title, review.song?.artist?.name]
      .some((value) => (value || "").toLowerCase().includes(filter.toLowerCase())))
    .sort((a, b) => {
      if (sort === "highest") return b.rating - a.rating;
      if (sort === "lowest") return a.rating - b.rating;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  if (isPending) {
    return <main className="flex min-h-screen items-center justify-center bg-[#0D0B12] text-[#B69AFF]">Loading your frequency...</main>;
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D0B12] p-6">
        <div className="w-full max-w-lg rounded-3xl border border-[#372B50] bg-[#181420] p-10 text-center">
          <div className="text-4xl text-[#D8FF73]">◉</div>
          <h1 className="mt-3 text-4xl font-bold text-[#B69AFF]">EchoSystem</h1>
          <p className="my-6 text-[#A39AAC]">Discover music worth sharing. Your frequency starts here.</p>
          <Link href="/login" className="inline-block rounded-xl bg-[#B69AFF] px-6 py-3 font-semibold text-[#0D0B12] hover:bg-[#D8FF73]">Get started</Link>
        </div>
      </main>
    );
  }

  const displayName = profile?.displayName || session.user.name || "Listener";
  const initial = displayName.charAt(0).toUpperCase();
  const avatar = profile?.avatarUrl;

  return (
    <main className="min-h-screen bg-[#0D0B12] text-[#F0EBF8]">
      <header className="sticky top-0 z-30 border-b border-[#372B50] bg-[#0D0B12]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-4 md:px-8">
          <Link href="/" className="flex items-center gap-3 text-xl font-bold tracking-tight text-[#B69AFF]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#372B50] text-[#D8FF73]">◉</span>
            EchoSystem
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/" aria-current="page" className="font-semibold text-[#D8FF73]">Home</Link>
            <Link href="/discover" className="text-[#A39AAC] transition hover:text-[#F0EBF8]">Discover</Link>
          </nav>
          <Link href="/surprise" className="rounded-full border border-[#D8FF73]/50 bg-[#D8FF73]/10 px-4 py-2 text-sm font-bold text-[#D8FF73] transition hover:bg-[#D8FF73] hover:text-[#0D0B12] hover:shadow-[0_0_20px_#D8FF7355]"><span className="mr-1">✦</span>Echo Shuffle</Link>

          <Link href="/profile" aria-label="View your profile" className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#8274B5] bg-[#372B50] text-[#D8FF73] transition hover:border-[#B69AFF]">
            {avatar ? (
              <span className="h-full w-full bg-cover bg-center" role="img" aria-label={`${displayName}'s profile picture`} style={{ backgroundImage: `url(${JSON.stringify(avatar)})` }} />
            ) : initial}
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-7 px-4 py-7 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)_280px] lg:px-8">
        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-5">
            <nav aria-label="Main navigation" className="space-y-2 text-sm">
              <Link href="/" aria-current="page" className="flex items-center gap-3 rounded-2xl bg-[#372B50] px-4 py-3 font-semibold text-[#D8FF73]">⌂ <span>Home</span></Link>
              <Link href="/discover" className="flex items-center gap-3 rounded-2xl px-4 py-3 text-[#A39AAC] transition hover:bg-[#181420] hover:text-white">♫ <span>Discover</span></Link>
              <Link href="/profile" className="flex items-center gap-3 rounded-2xl px-4 py-3 text-[#A39AAC] transition hover:bg-[#181420] hover:text-white">◉ <span>Profile</span></Link>
            </nav>
            <button type="button" onClick={() => setShowComposer(true)} className="w-full rounded-2xl bg-[#B69AFF] px-5 py-3 text-center text-sm font-bold text-[#0D0B12] transition hover:bg-[#D8FF73]">+ Write a review</button>
            <div className="rounded-2xl border border-[#372B50] bg-[#181420] p-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#D8FF73]">Your space</p>
              <p className="mt-3 truncate font-semibold">{displayName}</p>
              <p className="mt-1 text-xs text-[#A39AAC]">{profile?.username ? `@${profile.username}` : "Your music profile"}</p>
            </div>
          </div>
        </aside>

        <section aria-label="Reviews feed" className="min-w-0 overflow-hidden rounded-3xl border border-[#372B50] bg-[#181420]">
          <div className="border-b border-[#372B50] px-5 py-6 sm:px-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Your frequency is live</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">The conversation starts <span className="text-[#B69AFF]">here.</span></h1>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Music sounds better when everyone has something to say. Share reviews and join the conversation.</p>
          </div>

          <div className="border-b border-[#372B50] px-5 py-5 sm:px-7">
            {showComposer ? (
              <ReviewComposer onCreated={() => void handleReviewCreated()} onClose={() => setShowComposer(false)} />
            ) : (
              <button type="button" onClick={() => setShowComposer(true)} className="w-full rounded-2xl border border-[#514366] bg-[#272134] px-5 py-4 text-left text-sm text-[#A39AAC] transition hover:border-[#B69AFF]">
                What have you been listening to? <span className="float-right font-semibold text-[#D8FF73]">+ Review</span>
              </button>
            )}
          </div>

          <div className="border-b border-[#372B50] px-5 py-4 sm:px-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">{feedMode === "community" ? "Community reviews" : "My reviews"}</h2>
                <p className="mt-1 text-xs text-[#A39AAC]">Search and sort the reviews loaded below</p>
              </div>
              <div className="flex gap-2" role="group" aria-label="Feed selection">
                <button type="button" aria-pressed={feedMode === "community"} onClick={() => setFeedMode("community")} className={`rounded-full px-3 py-1.5 text-xs ${feedMode === "community" ? "bg-[#B69AFF] font-semibold text-[#0D0B12]" : "bg-[#372B50] text-[#A39AAC]"}`}>Community</button>
                <button type="button" aria-pressed={feedMode === "mine"} onClick={() => setFeedMode("mine")} className={`rounded-full px-3 py-1.5 text-xs ${feedMode === "mine" ? "bg-[#B69AFF] font-semibold text-[#0D0B12]" : "bg-[#372B50] text-[#A39AAC]"}`}>My reviews</button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_155px]">
              <input type="search" aria-label="Filter reviews" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search reviews, songs or artists..." className="w-full rounded-xl border border-[#514366] bg-[#272134] px-3 py-2.5 text-sm outline-none focus:border-[#B69AFF]" />
              <select aria-label="Sort reviews" value={sort} onChange={(event) => setSort(event.target.value)} className="rounded-xl border border-[#514366] bg-[#272134] px-3 py-2.5 text-sm outline-none focus:border-[#B69AFF]">
                <option value="newest">Newest first</option>
                <option value="highest">Highest rated</option>
                <option value="lowest">Lowest rated</option>
              </select>
            </div>
          </div>

          {error && <p role="alert" className="mx-5 mt-5 rounded-xl border border-[#FF719E]/30 bg-[#FF719E]/10 p-4 text-sm text-[#FF719E]">{error}</p>}

          {loading ? (
            <div className="space-y-4 p-5 sm:p-7" aria-label="Loading reviews">
              {[1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl bg-[#272134]" />)}
            </div>
          ) : reviews.length > 0 ? (
            <>
              {visibleReviews.length > 0 ? visibleReviews.map((review) => (
                <ReviewCard key={review._id} review={review} currentProfileId={profile?._id} onUpdated={handleReviewUpdated} onDeleted={handleReviewDeleted} />
              )) : <p className="p-6 text-sm text-[#A39AAC]">No loaded reviews match your search.</p>}
              {hasMore && (
                <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="w-full border-t border-[#372B50] px-4 py-5 text-sm font-medium text-[#B69AFF] transition hover:bg-[#272134] disabled:opacity-50">
                  {loadingMore ? "Loading reviews..." : "Load more reviews"}
                </button>
              )}
            </>
          ) : !error ? (
            <div className="px-6 py-16 text-center">
              <div className="text-4xl text-[#8274B5]">♫</div>
              <h3 className="mt-4 text-xl font-semibold">{feedMode === "community" ? "No community reviews yet" : "No reviews yet"}</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#A39AAC]">Find a song you love and start sharing what makes it special.</p>
              <Link href="/discover" className="mt-6 inline-block rounded-xl border border-[#8274B5] px-5 py-3 text-sm font-semibold text-[#B69AFF] hover:bg-[#272134]">Explore music</Link>
            </div>
          ) : null}
        </section>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Your circle</h2>
              <span className="text-xl text-[#B69AFF]">♡</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Find friends and see what everyone is listening to.</p>
            <div className="mt-5 rounded-2xl border border-dashed border-[#514366] bg-[#272134]/50 p-4 text-center">
              <p className="text-sm font-semibold">Friends coming soon</p>
              <p className="mt-2 text-xs text-[#A39AAC]">Your community will show up here once i&pos;s connected.</p>
            </div>
          </div>

          <div className="rounded-3xl border border-[#514366] bg-linear-to-br from-[#372B50] to-[#181420] p-6">
            <span className="text-2xl text-[#D8FF73]">★</span>
            <h2 className="mt-3 text-xl font-bold">Every opinion matters.</h2>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Discover tracks, rate your favorites and share your perspective.</p>
            <Link href="/discover" className="mt-5 inline-block text-sm font-semibold text-[#D8FF73] hover:underline">Explore tracks</Link>
          </div>
        </aside>
      </div>

      <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 pb-8 pt-4 text-xs text-[#8274B5] sm:px-8">
        <span>© 2026 EchoSystem</span>
        <span>Find your frequency.</span>
      </footer>
    </main>
  );
}
