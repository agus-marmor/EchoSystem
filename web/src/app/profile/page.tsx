
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

type Profile = {
  username: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  favoriteGenres?: string[];
};

const apiURL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const genres = [
  "Pop",
  "Rock",
  "Indie",
  "Alternative",
  "Electronic",
  "Hip-Hop",
  "R&B",
  "Jazz",
  "Classical",
  "Metal",
  "Latin",
  "Folk",
];

export default function ProfilePage() {
  const { data: session, isPending } = authClient.useSession();

  const [profile, setProfile] = useState<Profile | null>
(null);
  const [draft, setDraft] = useState<Profile | null>
(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() =>
 {
    if (!session?.user.id) return;

    const controller = new AbortController();

    async function loadProfile() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${apiURL}/api/profile/me`,
          {
            credentials: "include",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Could not load your profile");
        }

        const data = await response.json();

        if (controller.signal.aborted) return;

        setProfile(data.profile);
        setDraft(data.profile);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load profile"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () =>
 controller.abort();
  }, [session?.user.id]);

  function updateField(
    field: keyof Profile,
    value: string | string[]
  ) {
    setDraft((previous) =>

      previous ? { ...previous, [field]: value } : previous
    );
  }

  function toggleGenre(genre: string) {
    if (!draft) return;

    const current = draft.favoriteGenres || [];

    if (current.includes(genre)) {
      updateField(
        "favoriteGenres",
        current.filter((item) =>
 item !== genre)
      );
    } else if (current.length < 10) {
      updateField("favoriteGenres", [...current, genre]);
    }
  }

  async function saveProfile() {
    if (!draft) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${apiURL}/api/profile/me`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            username: draft.username.trim().toLowerCase(),
            displayName: draft.displayName.trim(),
            bio: draft.bio || "",
            avatarUrl: draft.avatarUrl || "",
            favoriteGenres: draft.favoriteGenres || [],
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : data.error?.message || "Could not save profile"
        );
      }

      setProfile(data.profile);
      setDraft(data.profile);
      setEditing(false);
      setSuccess("Profile updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save changes"
      );
    } finally {
      setSaving(false);
    }
  }

  if (isPending) {
    return (
      <main className="p-8 text-[#A39AAC]">

        Loading...
      </main>

    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center">

        <Link href="/login" className="text-[#B69AFF]">

          Log in to view your profile
        </Link>

      </main>

    );
  }

  return (
    <main className="min-h-screen bg-[#0D0B12] text-[#F0EBF8]">

      {/* navigation */}
      <header className="border-b border-[#372B50] bg-[#181420]">

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5">

          <Link
            href="/"
            className="text-2xl font-bold text-[#B69AFF]"
          >

            EchoSystem
          </Link>


          <nav className="flex items-center gap-5 text-sm">

            <Link
              href="/"
              className="text-[#A39AAC] hover:text-[#B69AFF]"
            >

              Home
            </Link>


            <span className="text-[#D8FF73]">

              Profile
            </span>

          </nav>

        </div>

      </header>


      <div className="mx-auto max-w-7xl px-5 py-8 md:px-8">

        <div className="mb-7">

          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D8FF73]">

            Your music identity
          </p>


          <h1 className="mt-2 text-3xl font-bold">

            My Profile
          </h1>


          <p className="mt-2 text-sm text-[#A39AAC]">

            Your space to share your taste and connect
            through music.
          </p>

        </div>


        {error && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-[#FF719E]/40 bg-[#FF719E]/10 p-4 text-sm text-[#FF719E]"
          >

            {error}
          </p>

        )}

        {success && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-[#D8FF73]/30 bg-[#D8FF73]/10 p-4 text-sm text-[#D8FF73]"
          >

            {success}
          </p>

        )}

        {loading ? (
          <div className="animate-pulse rounded-3xl bg-[#181420] p-12 text-center text-[#A39AAC]">

            Loading your profile...
          </div>

        ) : profile && draft ? (
          <>

            {/* profile banner */}
            <section className="mb-7 overflow-hidden rounded-3xl border border-[#372B50] bg-[#181420]">

              <div className="relative h-32 overflow-hidden bg-linear-to-r from-[#372B50] via-[#8274B5] to-[#251631] md:h-44">

                <div className="absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, transparent 0px, transparent 7px, #F0EBF8 8px, transparent 9px)",
                  }}
                />

              </div>


              <div className="px-6 pb-6 md:px-8">

                <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">

                  <div className="flex items-end gap-4">

                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#181420] bg-[#372B50] text-4xl font-bold text-[#B69AFF]">

                      {profile.avatarUrl ? (
                        <div
                          className="h-full w-full bg-cover bg-center"
                          role="img"
                          aria-label="Profile avatar"
                          style={{
                            backgroundImage: `url("${profile.avatarUrl}")`,
                          }}
                        />

                      ) : (
                        profile.displayName.charAt(0).toUpperCase()
                      )}
                    </div>


                    <div className="pb-1">

                      <h2 className="text-2xl font-bold">

                        {profile.displayName}
                      </h2>

                      <p className="text-sm text-[#A39AAC]">

                        @{profile.username}
                      </p>

                    </div>

                  </div>


                  <button
                    type="button"
                    onClick={() =>
 {
                      if (editing) {
                        setDraft(profile);
                        setError("");
                      }
                      setEditing(!editing);
                      setSuccess("");
                    }}
                    className="rounded-xl bg-[#B69AFF] px-5 py-3 text-sm font-semibold text-[#0D0B12] hover:bg-[#D8FF73]"
                  >

                    {editing ? "Cancel editing" : "Edit profile"}
                  </button>

                </div>


                <p className="mt-5 max-w-2xl text-sm leading-6 text-[#A39AAC]">

                  {profile.bio ||
                    "No bio yet. Tell people about your music taste."}
                </p>


                <div className="mt-5 flex flex-wrap gap-2">

                  {profile.favoriteGenres?.length ? (
                    profile.favoriteGenres.map((genre) =>
 (
                      <span
                        key={genre}
                        className="rounded-full border border-[#514366] bg-[#372B50] px-3 py-1.5 text-xs text-[#B69AFF]"
                      >

                        {genre}
                      </span>

                    ))
                  ) : (
                    <p className="text-xs text-[#A39AAC]">

                      Add your favorite genres to personalize
                      your profile.
                    </p>

                  )}
                </div>

              </div>

            </section>


            {/* edit profile */}
            {editing && (
              <section className="mb-7 rounded-3xl border border-[#8274B5] bg-[#181420] p-6 md:p-8">

                <h2 className="text-xl font-bold">

                  Edit your profile
                </h2>

                <p className="mt-1 text-sm text-[#A39AAC]">

                  Make your profile sound like you.
                </p>


                <form
                  onSubmit={(e) =>
 {
                    e.preventDefault();
                    void saveProfile();
                  }}
                  className="mt-6 space-y-5"
                >

                  <div className="grid gap-5 md:grid-cols-2">

                    <div>

                      <label
                        htmlFor="displayName"
                        className="mb-2 block text-sm"
                      >

                        Display name
                      </label>

                      <input
                        id="displayName"
                        className="auth-input"
                        value={draft.displayName}
                        onChange={(e) =>

                          updateField(
                            "displayName",
                            e.target.value
                          )
                        }
                        maxLength={80}
                        required
                      />

                    </div>


                    <div>

                      <label
                        htmlFor="username"
                        className="mb-2 block text-sm"
                      >

                        Username
                      </label>

                      <input
                        id="username"
                        className="auth-input"
                        value={draft.username}
                        onChange={(e) =>

                          updateField(
                            "username",
                            e.target.value
                          )
                        }
                        minLength={3}
                        maxLength={30}
                        pattern="[a-z0-9_]{3,30}"
                        required
                      />

                      <p className="mt-1 text-xs text-[#A39AAC]">

                        Lowercase letters, numbers and underscores.
                      </p>

                    </div>

                  </div>


                  <div>

                    <label
                      htmlFor="bio"
                      className="mb-2 block text-sm"
                    >

                      Bio
                    </label>

                    <textarea
                      id="bio"
                      rows={4}
                      maxLength={500}
                      className="auth-input resize-y"
                      value={draft.bio || ""}
                      onChange={(e) =>

                        updateField("bio", e.target.value)
                      }
                      placeholder="Tell us what kind of music moves you..."
                    />

                    <p className="mt-1 text-right text-xs text-[#A39AAC]">

                      {(draft.bio || "").length}/500
                    </p>

                  </div>


                  <div>

                    <label
                      htmlFor="avatarUrl"
                      className="mb-2 block text-sm"
                    >

                      Avatar URL
                    </label>

                    <input
                      id="avatarUrl"
                      type="url"
                      className="auth-input"
                      maxLength={2048}
                      value={draft.avatarUrl || ""}
                      onChange={(e) =>

                        updateField(
                          "avatarUrl",
                          e.target.value
                        )
                      }
                      placeholder="https://example.com/avatar.jpg"
                    />

                  </div>


                  <div>

                    <p className="mb-3 text-sm">

                      Favorite genres
                    </p>

                    <div className="flex flex-wrap gap-2">

                      {genres.map((genre) =>
 {
                        const selected =
                          draft.favoriteGenres?.includes(genre);

                        return (
                          <button
                            key={genre}
                            type="button"
                            onClick={() =>
 toggleGenre(genre)}
                            aria-pressed={!!selected}
                            className={`rounded-full border px-4 py-2 text-xs transition ${
                              selected
                                ? "border-[#B69AFF] bg-[#372B50] text-[#D8FF73]"
                                : "border-[#514366] bg-[#272134] text-[#A39AAC] hover:border-[#B69AFF]"
                            }`}
                          >

                            {selected ? "✓ " : "+ "}
                            {genre}
                          </button>

                        );
                      })}
                    </div>


                    <p className="mt-2 text-xs text-[#A39AAC]">

                      Choose up to 10 genres.
                    </p>

                  </div>


                  <div className="flex justify-end">

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-[#B69AFF] px-7 py-3 font-semibold text-[#0D0B12] hover:bg-[#D8FF73] disabled:opacity-50"
                    >

                      {saving ? "Saving..." : "Save changes"}
                    </button>

                  </div>

                </form>

              </section>

            )}

            {/* figma-inspired social layout */}
            <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr_1fr]">


              {/* center: music identity */}
              <section className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">

                <h2 className="text-lg font-bold">

                  My Music Identity
                </h2>


                <p className="mt-2 text-sm text-[#A39AAC]">

                  A little more about your frequency.
                </p>


                <div className="mt-5 space-y-4">

                  <div className="rounded-2xl bg-[#272134] p-4">

                    <p className="text-xs uppercase tracking-widest text-[#8274B5]">

                      Display name
                    </p>

                    <p className="mt-2 font-medium">

                      {profile.displayName}
                    </p>

                  </div>


                  <div className="rounded-2xl bg-[#272134] p-4">

                    <p className="text-xs uppercase tracking-widest text-[#8274B5]">

                      Username
                    </p>

                    <p className="mt-2 font-medium">

                      @{profile.username}
                    </p>

                  </div>


                  <div className="rounded-2xl bg-[#272134] p-4">

                    <p className="text-xs uppercase tracking-widest text-[#8274B5]">

                      Favorite genres
                    </p>


                    <p className="mt-2 text-sm">

                      {profile.favoriteGenres?.join(", ") ||
                        "Not selected yet"}
                    </p>

                  </div>


                  <div className="rounded-2xl bg-[#272134] p-4">

                    <p className="text-xs uppercase tracking-widest text-[#8274B5]">

                      Account email
                    </p>

                    <p className="mt-2 break-all text-sm">

                      {session.user.email}
                    </p>

                  </div>

                </div>

              </section>

              {/* left: comments */}
              <section className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">

                <div className="flex items-center justify-between">

                  <h2 className="text-lg font-bold">

                    My Reviews
                  </h2>

                  <span className="text-xl text-[#B69AFF]">

                    ♡
                  </span>

                </div>


                <p className="mt-2 text-sm text-[#A39AAC]">

                  Your opinions, your soundtrack.
                </p>


                <div className="mt-6 rounded-2xl border border-dashed border-[#514366] bg-[#272134]/50 p-5 text-center">

                  <p className="text-3xl text-[#B69AFF]">

                    ☆
                  </p>

                  <p className="mt-3 text-sm font-medium">

                    No reviews to display
                  </p>

                  <p className="mt-2 text-xs leading-5 text-[#A39AAC]">

                    Your ratings and comments will show
                    here once reviews are connected.
                  </p>

                </div>

              </section>



              {/* right: friends */}
              <section className="rounded-3xl border border-[#372B50] bg-[#181420] p-6">

                <div className="flex items-center justify-between">

                  <h2 className="text-lg font-bold">

                    My Circle
                  </h2>

                  <span className="text-xl text-[#D8FF73]">

                    ♫
                  </span>

                </div>


                <p className="mt-2 text-sm text-[#A39AAC]">

                  Music is better shared.
                </p>


                <div className="mt-6 rounded-2xl border border-dashed border-[#514366] bg-[#272134]/50 p-5 text-center">

                  <p className="text-3xl text-[#B69AFF]">

                    ♡
                  </p>


                  <p className="mt-3 text-sm font-medium">

                    Your music circle
                  </p>


                  <p className="mt-2 text-xs leading-5 text-[#A39AAC]">

                    Friends and recommendations will
                    appear here when social features
                    are ready.
                  </p>

                </div>

              </section>

            </div>

          </>

        ) : (
          <section className="rounded-3xl border border-[#372B50] bg-[#181420] p-8">

            <p className="text-[#A39AAC]">

              Your profile could not be loaded.
            </p>

            <p className="mt-2 text-sm text-[#A39AAC]">

              Check your backend connection and try
              refreshing the page.
            </p>

          </section>

        )}
      </div>

    </main>

  );
}
