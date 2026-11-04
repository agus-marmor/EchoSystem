
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

const songs = [
  { id: 1, title: "After Hours", subtitle: "Community favorite", rating: "5.0", reviews: 24 },
  { id: 2, title: "Night Drive", subtitle: "New discovery", rating: "4.8", reviews: 18 },
];

export default function Home() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [tab, setTab] = useState("Recommended");
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        alert(result.error.message || "Could not log out");
        return;
      }

      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  // check the session before showing the homepage
  if (isPending) {
    return <main className="p-8">Loading...</main>;
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-[#B69AFF]">echo.</h1>
          <p className="my-5 text-[#A39AAC]">
            Discover music worth sharing.
          </p>
          <Link href="/login" className="auth-button inline-block">
            Log in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl p-4 md:p-8">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-4xl font-bold">echo.</h1>

        <div className="flex items-center gap-4">
          <span className="text-sm text-[#A39AAC]">
            {session.user.name}
          </span>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-full bg-[#372B50] px-4 py-2 text-sm hover:bg-[#8274B5]"
          >
            {loggingOut ? "Signing out..." : "Logout"}
          </button>
        </div>
      </header>

      <section className="rounded-3xl bg-[#181420] p-6">
        <div className="mb-6">
          <h2 className="text-3xl font-semibold">Your Frequency</h2>
          <p className="mt-2 text-[#A39AAC]">
            Find your next favorite sound
          </p>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2">
          {["Recommended", "Best rated", "Worst rated"].map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`rounded-full px-2 py-3 text-sm ${
                tab === item
                  ? "bg-[#8274B5] text-[#0D0B12]"
                  : "bg-[#272134] text-[#F0EBF8]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {songs.map((song) => (
            <article
              key={song.id}
              className="flex items-center gap-4 rounded-3xl bg-[#272134] p-4"
            >
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[#372B50] text-3xl text-[#B69AFF]">
                ♫
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-xl font-semibold">{song.title}</h3>
                <p className="text-[#A39AAC]">{song.subtitle}</p>
                <p className="mt-3">
                  <span className="text-[#D8FF73]">☆ {song.rating}</span>
                  <span className="ml-2 text-sm text-[#A39AAC]">
                    · {song.reviews} reviews
                  </span>
                </p>
              </div>

              <button
                type="button"
                disabled
                title="Playback coming later"
                className="rounded-full bg-[#B69AFF] px-3 py-2 text-[#0D0B12] opacity-50"
              >
                ▶
              </button>
            </article>
          ))}
        </div>
        <p className="mt-4 text-xs text-[#A39AAC]">
          Sample songs for the frontend preview
        </p>
      </section>
    </main>
  );
}
