"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { getFriendships, getMyProfile, sendFriendRequest, respondToRequest, removeFriendship, type Friendship } from "@/lib/friendships-api";
import ReviewCard from "@/components/reviews/ReviewCard";
import { getProfileReviews } from "@/lib/reviews-api";
import type { Review, ReviewAuthor } from "@/types/review";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
type PublicProfile = ReviewAuthor & { bio?: string; favoriteGenres?: string[] };

export default function PublicProfilePage() {
  return <Suspense fallback={<p className="p-8 text-[#A39AAC]">Loading listener...</p>}><ProfileRoute /></Suspense>;
}

function ProfileRoute() {
  const { id } = useParams<{ id: string }>();
  return <ProfileContent key={id} id={id} />;
}

function ProfileContent({ id }: { id: string }) {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const response = await fetch(`${apiURL}/api/public-profiles/${encodeURIComponent(id)}`, { signal });
      if (!response.ok) throw new Error("Could not find this listener.");
      const data: { profile: PublicProfile } = await response.json();
      const result = await getProfileReviews(id, 1, signal);
      if (signal.aborted) return;
      setProfile(data.profile);
      setReviews(result.reviews);
      setHasMore(result.hasMore);
    }
    void load().catch((err: unknown) => { if (!signal.aborted) setError(err instanceof Error ? err.message : "Could not load profile."); });
    return () => controller.abort();
  }, [id]);
  async function loadMore() {
    setBusy(true);
    try {
      const result = await getProfileReviews(id, page + 1);
      setReviews((old) => [...old, ...result.reviews.filter((review) => !old.some((item) => item._id === review._id))]);
      setPage(result.page);
      setHasMore(result.hasMore);
    } catch { setError("Could not load more reviews."); } finally { setBusy(false); }
  }
  return <main className="mx-auto w-full max-w-5xl px-5 py-8 text-[#F0EBF8] sm:px-8">
    <Link href="/friends" className="text-sm text-[#B69AFF]">← Friends</Link>
    {error && <p role="alert" className="mt-4 text-sm text-[#FF719E]">{error}</p>}
    {!profile && !error && <p className="mt-5 text-[#A39AAC]">Loading listener...</p>}
    {profile && <>
      <header className="mt-5 flex items-start gap-5 border-b border-[#372B50] pb-7">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#372B50] text-3xl text-[#D8FF73]">{profile.avatarUrl ? <span role="img" aria-label={`${profile.displayName} avatar`} className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(profile.avatarUrl)})` }} /> : profile.displayName[0]}</div>
        <div className="min-w-0"><h1 className="break-words text-3xl font-semibold">{profile.displayName}</h1><p className="text-sm text-[#A39AAC]">@{profile.username}</p>{profile.bio && <p className="mt-3 break-words text-sm">{profile.bio}</p>}
          {userId && <FriendshipActions key={`${userId}:${id}`} id={id} />}
          <div className="mt-4">
            <p className="text-xs text-[#A39AAC]">Favorite genres</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {profile.favoriteGenres?.length ? profile.favoriteGenres.map((genre) => <span key={genre} className="rounded-md bg-[#272134] px-3 py-1 text-xs text-[#B69AFF]">{genre}</span>) : <p className="text-xs text-[#A99ACF]">Not selected yet.</p>}
            </div>
          </div>
        </div>
      </header>
      <div className="mt-6 min-w-0">
        <section className="overflow-hidden rounded-2xl border border-[#372B50] bg-[#181420]"><h2 className="border-b border-[#372B50] p-5 font-semibold">Reviews</h2>{reviews.map((review) => <ReviewCard key={review._id} review={review} />)}{!reviews.length && <p className="p-5 text-sm text-[#A39AAC]">No reviews yet.</p>}{hasMore && <button type="button" disabled={busy} onClick={() => void loadMore()} className="w-full p-4 text-sm text-[#B69AFF]">Load more</button>}</section>

      </div>
    </>}
  </main>;
}

function FriendshipActions({ id }: { id: string }) {
  const [myId, setMyId] = useState<string | null>(null);
  const [relationship, setRelationship] = useState<Friendship | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  // check both pending directions before allowing a new request
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const { profile } = await getMyProfile(signal);
      if (signal.aborted) return;
      if (profile._id === id) {
        setMyId(profile._id);
        setLoading(false);
        return;
      }
      const lists = await Promise.all([
        getFriendships("accepted", undefined, signal),
        getFriendships("pending", "incoming", signal),
        getFriendships("pending", "outgoing", signal),
      ]);
      if (signal.aborted) return;
      const match = lists.flat().find((friend) =>
        (friend.requesterId === profile._id && friend.recipientId === id) ||
        (friend.recipientId === profile._id && friend.requesterId === id)
      );
      setMyId(profile._id);
      setRelationship(match ?? null);
      setLoading(false);
    }
    void load().catch((err: unknown) => {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : "Could not load friendship.");
      setLoading(false);
    });
    return () => controller.abort();
  }, [id, version]);

  async function change(action: "send" | "accept" | "reject" | "cancel") {
    if (busy || loading || !myId || myId === id) return;
    setBusy(true);
    setError("");
    try {
      if (action === "send") {
        const result = await sendFriendRequest(id);
        setRelationship(result.friendship);
      } else if (relationship) {
        if (action === "cancel") {
          await removeFriendship(relationship._id);
          setRelationship(null);
        } else {
          const result = await respondToRequest(relationship._id, action === "accept" ? "accepted" : "rejected");
          setRelationship(result.friendship.status === "rejected" ? null : result.friendship);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update friendship.");
      setLoading(true);
      setVersion((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  const button = "rounded-lg border border-[#514366] px-3 py-2 text-xs font-semibold text-[#B69AFF] hover:bg-[#372B50] disabled:opacity-50";
  const primary = "rounded-lg bg-[#B69AFF] px-4 py-2 text-xs font-semibold text-[#0D0B12] hover:bg-[#D8FF73] disabled:opacity-50";
  if (myId === id) return null;
  const date = relationship?.updatedAt ? new Date(relationship.updatedAt) : null;
  return <div className="mt-3 space-y-2">
    {loading ? <p className="text-xs text-[#A39AAC]">Checking friendship...</p> : myId && !error ? (
      relationship?.status === "accepted" ? <p className="text-xs text-[#A39AAC]">{date && !Number.isNaN(date.getTime()) ? `Friends since ${date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Friends"}</p> :
      relationship?.status === "pending" ? (
        relationship.requesterId === myId ? <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-[#A39AAC]">Request sent</span><button type="button" disabled={busy} onClick={() => void change("cancel")} className={button}>Cancel request</button></div> :
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-[#A39AAC]">Friend request received</span><button type="button" disabled={busy} onClick={() => void change("accept")} className={primary}>Accept</button><button type="button" disabled={busy} onClick={() => void change("reject")} className={button}>Decline</button></div>
      ) : <button type="button" disabled={busy} onClick={() => void change("send")} className={primary}>{busy ? "Sending..." : "+ Add friend"}</button>
    ) : null}
    {error && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-xs text-[#FF719E]">{error}</p><button type="button" disabled={loading || busy} className={button} onClick={() => { setError(""); setLoading(true); setVersion((value) => value + 1); }}>Retry</button></div>}
  </div>;
}
