"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { getFriendships, getMyProfile } from "@/lib/friendships-api";
import type { ReviewAuthor } from "@/types/review";

export default function FriendCircle() {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return <p className="mt-4 text-sm text-[#A39AAC]">Loading your circle...</p>;
  if (!session) return <Link href="/login" className="mt-4 inline-block text-sm text-[#B69AFF]">Log in to find friends</Link>;
  return <CircleContent key={session.user.id} />;
}

function CircleContent() {
  const [friends, setFriends] = useState<ReviewAuthor[]>([]);
  const [incoming, setIncoming] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // load the accepted friends and incoming requests for this account
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      getMyProfile(signal),
      getFriendships("accepted", undefined, signal),
      getFriendships("pending", "incoming", signal),
    ]).then(([{ profile }, accepted, requests]) => {
      if (signal.aborted) return;
      setFriends(accepted.map((item) => item.requesterId === profile._id ? item.recipient : item.requester)
        .filter((person): person is ReviewAuthor => person !== null));
      setIncoming(requests.length);
    }).catch((err: unknown) => {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Could not load friends.");
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  return (
    <div className="mt-5 space-y-3">
      {loading ? <p className="text-sm text-[#A39AAC]">Loading your circle...</p> : error ? (
        <p role="alert" className="text-sm text-[#FF719E]">{error}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A39AAC]">
            <span><strong className="text-[#D8FF73]">{friends.length}</strong> friends</span>
            <span><strong className="text-[#D8FF73]">{incoming}</strong> incoming requests</span>
          </div>
          {friends.slice(0, 5).map((friend) => (
            <div key={friend._id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#514366] bg-[#272134] p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#8274B5] bg-[#372B50] text-[#D8FF73]">
                {friend.avatarUrl ? <span role="img" aria-label={`${friend.displayName}'s avatar`} className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(friend.avatarUrl)})` }} /> : (friend.displayName || friend.username || "?").charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <Link href={`/listeners/${friend._id}`} className="block truncate text-sm font-semibold hover:text-[#B69AFF]">{friend.displayName || friend.username}</Link>
                <p className="truncate text-xs text-[#A39AAC]">@{friend.username}</p>
              </div>
            </div>
          ))}
          {!friends.length && <p className="rounded-xl border border-dashed border-[#514366] p-4 text-sm text-[#A39AAC]">Your circle is empty. Find someone to share music with.</p>}
          {friends.length > 5 && <p className="text-xs text-[#A39AAC]">+{friends.length - 5} more friends</p>}
        </>
      )}
      <Link href="/friends" className="block rounded-xl border border-[#514366] bg-[#372B50] px-4 py-2.5 text-center text-sm font-semibold text-[#B69AFF] hover:border-[#B69AFF]">Manage friends</Link>
    </div>
  );
}
