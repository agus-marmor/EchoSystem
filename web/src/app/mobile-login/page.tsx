"use client";

import { useRef, useState } from "react";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";
import { authClient } from "@/lib/auth-client";

export default function MobileLoginPage() {
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const submitting = useRef(false);

  async function respond(approve: boolean) {
    const userCode = code.replace(/[\s-]/g, "").toUpperCase();
    if (submitting.current || !session || done) return;
    if (!/^[A-Z0-9]{8}$/.test(userCode)) {
      setMessage("Enter the eight characters shown in the EchoSystem app.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const grant = await authClient.device({ query: { user_code: userCode } });
      if (grant.error || grant.data?.client_id !== "echosystem-mobile" || grant.data.status !== "pending") {
        setMessage("This code is unavailable. Check the code or start again on your phone.");
        return;
      }
      const result = approve
        ? await authClient.device.approve({ userCode })
        : await authClient.device.deny({ userCode });
      if (result.error) {
        setMessage("This request could not be completed. Check the code and try again.");
        return;
      }
      setDone(true);
      setMessage(approve
        ? "Phone approved. Return to the app and tap Finish sign-in."
        : "Request declined. You can close this page.");
    } catch {
      setMessage("Could not reach EchoSystem. Check your connection and try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <section className="w-full max-w-md space-y-5 rounded-3xl bg-[#181420] p-7 text-[#F0EBF8]">
        <p className="text-2xl font-bold text-[#B69AFF]">EchoSystem</p>
        <h1 className="text-3xl font-bold">Connect your phone</h1>
        {isPending ? <p>Checking your account…</p> : sessionError ? (
          <button type="button" onClick={() => void refetch()}>Could not load your account. Retry</button>
        ) : !session ? (
          <>
            <p>Sign in to approve the code on your phone.</p>
            <GoogleLoginButton connectPhone />
          </>
        ) : !done ? (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void respond(true); }}>
            <p>Connect your phone to <strong className="break-words">{session.user.email}</strong>.</p>
            <label htmlFor="mobile-code" className="block">Code shown in your EchoSystem app</label>
            <input id="mobile-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
              maxLength={12} value={code} onChange={(event) => setCode(event.target.value)}
              disabled={busy} required className="w-full rounded-xl border border-[#514366] bg-[#272134] p-3 text-lg uppercase tracking-widest" />
            <p className="text-sm text-[#AAA1B4]">Only approve a code you requested on your own phone.</p>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className="rounded-xl bg-[#B69AFF] px-5 py-3 font-semibold text-[#181420] disabled:opacity-50">Approve phone</button>
              <button type="button" disabled={busy} onClick={() => void respond(false)} className="rounded-xl border border-[#514366] px-5 py-3">Decline</button>
            </div>
          </form>
        ) : null}
        {message && <p role="status" className="text-sm">{message}</p>}
      </section>
    </main>
  );
}
