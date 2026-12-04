"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import LoginRequired from "@/components/auth/LoginRequired";
import { getMyProfile, getFriendships, searchProfiles, sendFriendRequest, respondToRequest, removeFriendship, type Friendship } from "@/lib/friendships-api";
import type { ReviewAuthor } from "@/types/review";

const panel = "rounded-3xl border border-[#372B50] bg-[#181420] p-5";
const button = "rounded-xl border border-[#514366] bg-[#372B50] px-3 py-2 text-xs font-semibold text-[#B69AFF] hover:border-[#B69AFF] disabled:opacity-50";

export default function FriendsPage() {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return <p className="p-8 text-[#B69AFF]">Loading your frequency...</p>;
  if (!session) return <LoginRequired />;

  return <FriendsContent key={session.user.id} userId={session.user.id} />;
}

function FriendsContent({ userId }: { userId: string }) {
  const [profileId, setProfileId] = useState("");
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [incoming, setIncoming] = useState<Friendship[]>([]);
  const [outgoing, setOutgoing] = useState<Friendship[]>([]);
  const [mode, setMode] = useState<"friends" | "search">("friends");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ReviewAuthor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  // load the three relationship lists separately to preserve request direction
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      try {
        const [me, accepted, received, sent] = await Promise.all([
          getMyProfile(controller.signal),
          getFriendships("accepted", undefined, controller.signal),
          getFriendships("pending", "incoming", controller.signal),
          getFriendships("pending", "outgoing", controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setProfileId(me.profile._id);
        setFriends(accepted);
        setIncoming(received);
        setOutgoing(sent);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load friends.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [userId, version]);

  async function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSearching(true);
    setError("");
    setResults([]);
    setSearched(false);
    try {
      const data = await searchProfiles(query.trim());
      setResults(data.profiles);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find profiles.");
    } finally {
      setSearching(false);
    }
  }

  async function update(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update friendship.");
    } finally {
      setVersion((value) => value + 1);
      setBusy(false);
    }
  }

  function other(friendship: Friendship) {
    return friendship.requesterId === profileId ? friendship.recipient : friendship.requester;
  }

  const related = new Map([...friends, ...incoming, ...outgoing].map((item) => [other(item)?._id, item]));
  const candidates = results.filter((item) => item._id !== profileId);
  const disabled = loading || busy || !profileId;

  function identity(person: ReviewAuthor | null) {
    const name = person?.displayName || "Listener";
    const content = (
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#514366] bg-[#372B50] font-semibold text-[#D8FF73]">
          {person?.avatarUrl ? <span role="img" aria-label={`${name}'s avatar`} className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(person.avatarUrl)})` }} /> : name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-[#F0EBF8]">{name}</p>
          <p className="truncate text-xs text-[#A39AAC]">{person ? `@${person.username}` : "Profile unavailable"}</p>
        </div>
      </div>
    );

    return person ? (
      <Link href={`/listeners/${encodeURIComponent(person._id)}`} className="min-w-0 flex-1 rounded-lg hover:bg-[#272134] focus-visible:outline-2 focus-visible:outline-[#B69AFF]" aria-label={`View ${name}'s profile`}>
        {content}
      </Link>
    ) : content;
  }

  const visibleFriends = friends.filter((item) => {
    const person = other(item);
    const term = query.trim().toLowerCase();
    return !term || [person?.displayName, person?.username].some((value) => value?.toLowerCase().includes(term));
  });

  function selectMode(next: "friends" | "search") {
    setMode(next);
    setQuery("");
    setResults([]);
    setSearched(false);
  }

  return (
    <main className="min-h-screen bg-[#0D0B12] px-5 py-8 text-[#F0EBF8] md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">Your circle</p>
            <h1 className="mt-2 text-3xl font-bold">Find your <span className="text-[#B69AFF]">people.</span></h1>
            <p className="mt-2 text-sm text-[#A39AAC]">Connect with listeners and manage your friend requests.</p>
          </div>
          <button className={button} disabled={loading || busy} onClick={() => { setError(""); setVersion((value) => value + 1); }}>Refresh friends</button>
        </header>
        {error && <p role="alert" className="rounded-xl bg-[#FF719E]/10 p-4 text-sm text-[#FF719E]">{error}</p>}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {/* keep the friends list as the main panel */}
          <section className={`${panel} min-h-[520px] border-[#514366] p-5 sm:p-7`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Friends view" className="flex flex-wrap gap-2 rounded-xl bg-[#272134] p-1">
                <button type="button" aria-pressed={mode === "friends"} disabled={searching} onClick={() => selectMode("friends")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === "friends" ? "bg-[#B69AFF] text-[#0D0B12]" : "text-[#A39AAC]"}`}>Friends <span className="ml-1">{friends.length}</span></button>
                <button type="button" aria-pressed={mode === "search"} disabled={searching} onClick={() => selectMode("search")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === "search" ? "bg-[#B69AFF] text-[#0D0B12]" : "text-[#A39AAC]"}`}>+ Add a friend</button>
              </div>
            </div>
            <div className="mt-5 rounded-2xl border border-[#514366] bg-[#372B50]/40 p-4 sm:p-5">
              <form onSubmit={mode === "search" ? handleSearch : (e) => e.preventDefault()} className="flex gap-2">
                <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={50} aria-label={mode === "friends" ? "Filter friends" : "Search listeners"} placeholder={mode === "friends" ? "Search your friends..." : "Name or username"} className="min-w-0 flex-1 rounded-xl border border-[#514366] bg-[#181420] px-4 py-3 outline-none focus:border-[#B69AFF]" />
                {mode === "search" && <button className={button} disabled={disabled || searching || query.trim().length < 2}>{searching ? "Searching..." : "Search"}</button>}
              </form>
              <div className="mt-5 space-y-3">
                {loading && <p className="py-8 text-center text-sm text-[#A39AAC]">Loading your circle...</p>}
                {mode === "friends" ? (
                  <>
                    {visibleFriends.map((item) => (
                      <div key={item._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#514366] bg-[#181420] p-4">
                        {identity(other(item))}
                        <button className={button} disabled={disabled} onClick={() => void update(() => removeFriendship(item._id))}>Remove</button>
                      </div>
                    ))}
                    {!loading && !visibleFriends.length && <p className="py-12 text-center text-sm text-[#A39AAC]">{query.trim() ? "No matching friends." : "Your circle is empty. Add a friend to get started."}</p>}
                  </>
                ) : (
                  <>
                    {candidates.map((person) => (
                      <div key={person._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#514366] bg-[#181420] p-4">
                        {identity(person)}
                        {related.has(person._id) ? <span className="text-xs text-[#D8FF73]">{related.get(person._id)?.status === "accepted" ? "Friends" : "Request pending"}</span> : <button className={button} disabled={disabled} onClick={() => void update(() => sendFriendRequest(person._id))}>Add friend</button>}
                      </div>
                    ))}
                    {!searching && !candidates.length && <p className="py-12 text-center text-sm text-[#A39AAC]">{searched ? "No listeners found." : "Search for a listener to add to your circle."}</p>}
                  </>
                )}
              </div>
            </div>
          </section>

          {/* keep incoming and outgoing requests beside the friends list */}
          <aside className="min-w-0 space-y-4">
            {([{ title: "Incoming requests", items: incoming, kind: "incoming" }, { title: "Outgoing requests", items: outgoing, kind: "outgoing" }] as const).map(({ title, items, kind }) => (
              <section key={kind} className={panel}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{title}</h2>
                  <span className="rounded-full bg-[#372B50] px-3 py-1 text-xs font-semibold text-[#D8FF73]">{items.length}</span>
                </div>
                {!loading && !items.length && <p className="mt-4 text-sm text-[#A39AAC]">Nothing here yet.</p>}
                {items.map((item) => (
                  <div key={item._id} className="mt-3 space-y-3 rounded-xl bg-[#272134] p-3">
                    {identity(other(item))}
                    <div className="flex flex-wrap gap-2">
                      {kind === "incoming" ? <><button className={`${button} flex-1`} disabled={disabled} onClick={() => void update(() => respondToRequest(item._id, "accepted"))}>Accept</button><button className={`${button} flex-1`} disabled={disabled} onClick={() => void update(() => respondToRequest(item._id, "rejected"))}>Reject</button></> : <button className={button} disabled={disabled} onClick={() => void update(() => removeFriendship(item._id))}>Cancel</button>}
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </aside>
        </div>
      </div>
    </main>
  );
}
