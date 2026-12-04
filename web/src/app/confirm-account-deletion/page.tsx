"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function ConfirmAccountDeletion() {
  const { data: session, isPending } = authClient.useSession();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);

  // read the fragment only after the user explicitly confirms
  async function deleteAccount() {
    if (!confirmed || busy) return;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) { setError("Missing confirmation token. Request a new email."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${apiURL}/api/me/account-deletion/confirm`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, confirm: true }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Could not delete account.");
      }
      window.history.replaceState(null, "", window.location.pathname);
      setDeleted(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not delete account."); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-lg px-5 py-16 text-[#F0EBF8]">
    <section className="rounded-2xl border border-[#372B50] bg-[#181420] p-6">
      <h1 className="text-2xl font-semibold">{deleted ? "Account deleted" : "Confirm account deletion"}</h1>
      {deleted ? <a href="/login" className="mt-5 inline-block text-[#B69AFF]">Return to login</a> : isPending ? <p className="mt-4">Loading...</p> : !session ? <p className="mt-4 text-sm">Sign in again and reopen the link from your email. <Link href="/login" className="text-[#B69AFF]">Sign in</Link></p> : <>
        <p className="mt-4 break-all text-sm text-[#A39AAC]">You are signed in as {session.user.email}. This action cannot be undone.</p>
        <label className="mt-5 flex items-center gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I understand and want to delete my account.</label>
        <button type="button" disabled={!confirmed || busy} onClick={() => void deleteAccount()} className="mt-5 rounded-lg bg-[#FF719E] px-4 py-2 font-semibold text-[#0D0B12] disabled:opacity-50">{busy ? "Deleting..." : "Permanently delete account"}</button>
        {error && <p role="alert" className="mt-4 text-sm text-[#FF719E]">{error}</p>}
        <Link href="/settings" className="mt-5 block text-sm text-[#B69AFF]">Cancel or request a new link</Link>
      </>}
    </section>
  </main>;
}
