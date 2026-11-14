"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ReviewCard from "@/components/reviews/ReviewCard";
import { getProfileReviews } from "@/lib/reviews-api";
import type { Review } from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function ProfileReviews() {
  const [profileId, setProfileId] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadReviews() {
      try {
        const response = await fetch(`${apiURL}/api/profile/me`, {
          credentials: "include",
          signal: controller.signal,
        });

        if (!response.ok) throw new Error("Could not load profile reviews.");

        const data: { profile: { _id: string } } = await response.json();
        const result = await getProfileReviews(data.profile._id, 1, controller.signal);
        if (controller.signal.aborted) return;

        setProfileId(data.profile._id);
        setReviews(result.reviews);
        setHasMore(result.hasMore);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load reviews.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReviews();
    return () => controller.abort();
  }, []);

  async function loadMore() {
    if (!profileId) return;

    try {
      const result = await getProfileReviews(profileId, page + 1);
      setReviews((previous) => [...previous, ...result.reviews]);
      setPage(result.page);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reviews.");
    }
  }

  return (
    <section aria-label="Your review history" className="mb-7 overflow-hidden rounded-3xl border border-[#372B50] bg-[#181420]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#372B50] p-6">
        <div>
          <h2 className="text-xl font-bold">My reviews and comments</h2>
          <p className="mt-1 text-sm text-[#A39AAC]">Edit your reviews or open their comment threads.</p>
        </div>
        <Link href="/discover" className="rounded-xl bg-[#B69AFF] px-4 py-2 text-sm font-semibold text-[#0D0B12]">Review a song</Link>
      </div>
      {error && <p role="alert" className="p-5 text-sm text-[#FF719E]">{error}</p>}
      {loading && <p className="p-6 text-sm text-[#A39AAC]">Loading reviews...</p>}
      {!loading && reviews.length === 0 && !error && <p className="p-6 text-sm text-[#A39AAC]">No reviews yet.</p>}
      {reviews.map((review) => (
        <ReviewCard key={review._id} review={review} currentProfileId={profileId}
          onUpdated={(updated) => setReviews((previous) => previous.map((old) => old._id === updated._id ? updated : old))}
          onDeleted={(id) => setReviews((previous) => previous.filter((old) => old._id !== id))} />
      ))}
      {hasMore && <button type="button" onClick={() => void loadMore()} className="w-full border-t border-[#372B50] p-4 text-sm text-[#B69AFF]">Load more reviews</button>}
    </section>
  );
}
