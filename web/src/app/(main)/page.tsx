"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import ReviewCard from "@/components/reviews/ReviewCard";
import GenreReviewExplorer from "@/components/discover/GenreReviewExplorer";
import ReviewComposer from "@/components/reviews/ReviewComposer";
import FriendCircle from "@/components/social/FriendCircle";
import { getCommunityFeed, getFriendsFeed, getProfileReviews } from "@/lib/reviews-api";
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
  const [feedMode, setFeedMode] = useState<"community" | "mine" | "friends">("community");

  const requestVersion = useRef(0);
  const activeMode = userId ? feedMode : "community";

  // keep the selected feed consistent across pagination and review updates
  useEffect(() => {
    if (isPending) return;

    const controller = new AbortController();
    requestVersion.current++;

    async function loadHome() {
      setLoading(true);
      setError("");
      setReviews([]);
      setLoadingMore(false);
      setHasMore(false);

      try {
        let currentProfile: Profile | null = null;

        if (userId) {
          try {
            const response = await fetch(`${apiURL}/api/profile/me`, {
              credentials: "include",
              signal: controller.signal,
            });
            if (response.ok) {
              const data: { profile: Profile } = await response.json();
              currentProfile = data.profile;
            }
          } catch (err) {
            if (controller.signal.aborted) return;
            // Profile loading shouldn't prevent the public feed from appearing.
            console.error("Could not load profile:", err);
          }
        }

        if (controller.signal.aborted) return;
        setProfile(currentProfile);

        const result = activeMode === "friends"
          ? await getFriendsFeed(1, controller.signal)
          : activeMode === "mine"
            ? currentProfile ? await getProfileReviews(currentProfile._id, 1, controller.signal) : { reviews: [], hasMore: false }
            : await getCommunityFeed(1, controller.signal);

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
  }, [userId, isPending, activeMode]);

  async function loadMore() {
    if (loadingMore || (activeMode === "mine" && !profile)) return;
    const version = requestVersion.current;

    setLoadingMore(true);
    setError("");

    try {
      const result = activeMode === "friends"
        ? await getFriendsFeed(page + 1)
        : activeMode === "community"
          ? await getCommunityFeed(page + 1)
          : await getProfileReviews(profile!._id, page + 1);
      if (version !== requestVersion.current) return;

      setReviews((previous) => [
        ...previous,
        ...result.reviews.filter((review) => !previous.some((old) => old._id === review._id)),
      ]);
      setPage(result.page);
      setHasMore(result.hasMore);
    } catch (err) {
      if (version === requestVersion.current) setError(err instanceof Error ? err.message : "Could not load more reviews.");
    } finally {
      if (version === requestVersion.current) setLoadingMore(false);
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
    const version = ++requestVersion.current;
    setLoadingMore(false);

    try {
      const result = activeMode === "friends"
        ? await getFriendsFeed()
        : activeMode === "community"
          ? await getCommunityFeed()
          : profile ? await getProfileReviews(profile._id) : { reviews: [], page: 1, hasMore: false };
      if (version !== requestVersion.current) return;

      setReviews(result.reviews);
      setPage(1);
      setHasMore(result.hasMore);
    } catch (err) {
      if (version === requestVersion.current) setError(err instanceof Error ? err.message : "Could not refresh reviews.");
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

  return (
    <main className="min-h-screen bg-[#0D0B12] text-[#F0EBF8]">

      <div className="mx-auto grid max-w-7xl gap-7 px-4 py-7 sm:px-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:px-8">
        <section aria-label="Reviews feed" className="min-w-0 overflow-hidden rounded-3xl border border-[#372B50] bg-[#181420]">
          <div className="border-b border-[#372B50] px-5 py-6 sm:px-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Your frequency is live</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">The conversation starts <span className="text-[#B69AFF]">here.</span></h1>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Music sounds better when everyone has something to say. Share reviews and join the conversation.</p>
          </div>

          <div className="border-b border-[#372B50] px-5 py-5 sm:px-7">
            {session && showComposer ? (
              <ReviewComposer onCreated={() => void handleReviewCreated()} onClose={() => setShowComposer(false)} />
            ) : session ? (
              <button type="button" onClick={() => setShowComposer(true)} className="w-full rounded-2xl border border-[#514366] bg-[#272134] px-5 py-4 text-left text-sm text-[#A39AAC] transition hover:border-[#B69AFF]">
                What have you been listening to? <span className="float-right font-semibold text-[#D8FF73]">+ Review</span>
              </button>
            ) : (
              <Link href="/login" className="block w-full rounded-2xl border border-[#514366] bg-[#272134] px-5 py-4 text-left text-sm text-[#A39AAC] transition hover:border-[#B69AFF]">
                Log in to share what you&apos;ve been listening to <span className="float-right font-semibold text-[#D8FF73]">+ Review</span>
              </Link>
            )}
          </div>

          <div className="border-b border-[#372B50] px-5 py-4 sm:px-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">{activeMode === "community" ? "Community reviews" : activeMode === "friends" ? "Friends reviews" : "My reviews"}</h2>
                <p className="mt-1 text-xs text-[#A39AAC]">Search and sort the reviews loaded below</p>
              </div>
              <div className="flex gap-2" role="group" aria-label="Feed selection">
                <button type="button" aria-pressed={activeMode === "community"} onClick={() => setFeedMode("community")} className={`rounded-full px-3 py-1.5 text-xs ${activeMode === "community" ? "bg-[#B69AFF] font-semibold text-[#0D0B12]" : "bg-[#372B50] text-[#A39AAC]"}`}>Community</button>
                {(["mine", "friends"] as const).map((mode) => session ? (
                  <button key={mode} type="button" aria-pressed={activeMode === mode} onClick={() => setFeedMode(mode)} className={`rounded-full px-3 py-1.5 text-xs ${activeMode === mode ? "bg-[#B69AFF] font-semibold text-[#0D0B12]" : "bg-[#372B50] text-[#A39AAC]"}`}>{mode === "mine" ? "Me" : "Friends"}</button>
                ) : (
                  <Link key={mode} href="/login" className="rounded-full bg-[#372B50] px-3 py-1.5 text-xs text-[#A39AAC]">{mode === "mine" ? "Me" : "Friends"}</Link>
                ))}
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

          {loading || isPending ? (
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
              <div className="text-4xl text-[#A99ACF]">♫</div>
              <h3 className="mt-4 text-xl font-semibold">{activeMode === "community" ? "No community reviews yet" : activeMode === "friends" ? "No reviews from friends yet" : "No reviews yet"}</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#A39AAC]">Find a song you love and start sharing what makes it special.</p>
              <Link href="/discover" className="mt-6 inline-block rounded-xl border border-[#8274B5] px-5 py-3 text-sm font-semibold text-[#B69AFF] hover:bg-[#272134]">Explore music</Link>
            </div>
          ) : null}
        </section>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <GenreReviewExplorer />
          <div className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Your circle</h2>
              <span className="text-xl text-[#B69AFF]">♡</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Find friends and see what everyone is listening to.</p>
            <FriendCircle />
          </div>

          <div className="rounded-3xl border border-[#514366] bg-linear-to-br from-[#372B50] to-[#181420] p-6">
            <span className="text-2xl text-[#D8FF73]">★</span>
            <h2 className="mt-3 text-xl font-bold">Every opinion matters.</h2>
            <p className="mt-3 text-sm leading-6 text-[#A39AAC]">Discover tracks, rate your favorites and share your perspective.</p>
            <Link href="/discover" className="mt-5 inline-block text-sm font-semibold text-[#D8FF73] hover:underline">Explore tracks</Link>
          </div>
        </aside>
      </div>

      <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 pb-8 pt-4 text-xs text-[#A99ACF] sm:px-8">
        <span>© 2026 EchoSystem</span>
        <span>Find your frequency.</span>
      </footer>
    </main>
  );
}
