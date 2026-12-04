"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import LoginRequired from "@/components/auth/LoginRequired";
import { useRouter } from "next/navigation";

const apiURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function SettingsPage() {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return <p className="p-8 text-[#A39AAC]">Loading settings...</p>;
  if (!session) return <LoginRequired />;
  return <AccountSettings key={session.user.id} email={session.user.email} verified={session.user.emailVerified} />;
}

function AccountSettings({ email, verified }: { email: string; verified: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reauth, setReauth] = useState(false);

  // request the confirmation email without deleting anything yet
  async function requestDeletion() {
    setBusy(true);
    setMessage("");
    setError("");
    setReauth(false);
    try {
      const response = await fetch(`${apiURL}/api/me/account-deletion/request`, { method: "POST", credentials: "include" });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setReauth(response.status === 403 && verified);
        throw new Error(body?.error || "Could not request account deletion.");
      }
      setMessage("Check your email for the confirmation link. It expires in 15 minutes.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request account deletion.");
    } finally { setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 text-[#F0EBF8]">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <section className="mt-7 divide-y divide-[#372B50] rounded-2xl border border-[#372B50] bg-[#181420]">
        <div className="p-5"><h2 className="font-semibold">Account</h2><p className="mt-2 break-all text-sm text-[#A39AAC]">{email} · {verified ? "Verified" : "Not verified"}</p></div>
        <Link href="/profile" className="flex justify-between p-5 text-sm hover:text-[#B69AFF]">Edit profile and favorite genres <span aria-hidden="true">›</span></Link>
        <Link href="/forgot-password" className="flex justify-between p-5 text-sm hover:text-[#B69AFF]">Reset password <span aria-hidden="true">›</span></Link>
        <Link href="/friends" className="flex justify-between p-5 text-sm hover:text-[#B69AFF]">Manage friends <span aria-hidden="true">›</span></Link>
      </section>
      <section className="mt-8 rounded-2xl border border-[#FF719E]/30 bg-[#181420] p-5">
        <h2 className="font-semibold text-[#FF719E]">Delete account</h2>
        <p className="mt-2 text-sm leading-6 text-[#A39AAC]">Permanently delete your account. You must confirm the request through your verified email.</p>
        <button type="button" disabled={busy || !verified} onClick={() => void requestDeletion()} className="mt-4 rounded-lg border border-[#FF719E]/60 px-4 py-2 text-sm text-[#FF719E] disabled:opacity-50">{busy ? "Sending..." : "Send confirmation email"}</button>
        {!verified && <p className="mt-3 text-sm text-[#A39AAC]">Verify your email first.</p>}
        {message && <p role="status" className="mt-3 text-sm text-[#D8FF73]">{message}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-[#FF719E]">{error}</p>}
        {reauth && <button type="button" onClick={() => void authClient.signOut({ fetchOptions: { onSuccess: () => { router.push("/login"); } } })} className="mt-3 text-sm text-[#B69AFF] underline">Sign out and sign in again</button>}
      </section>
    </main>
  );
}
