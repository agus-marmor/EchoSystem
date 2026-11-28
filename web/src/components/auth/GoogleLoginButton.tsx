
"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function GoogleLoginButton({ connectPhone = false }: { connectPhone?: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loginWithGoogle() {
    setLoading(true);
    setError("");

    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: new URL(connectPhone ? "/mobile-login" : "/", window.location.origin).href,
        errorCallbackURL: new URL(connectPhone ? "/mobile-login?failed=1" : "/login", window.location.origin).href,
      });

      if (result.error) {
        setError(result.error.message || "Google login failed");
        setLoading(false);
      }
    } catch {
      setError("Could not connect to Google");
      setLoading(false);
    }
  }

  return (
    <div className="w-full">

      <button
        type="button"
        onClick={loginWithGoogle}
        disabled={loading}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#514366] bg-[#272134] px-4 py-3 text-[#F0EBF8] transition hover:border-[#B69AFF] disabled:opacity-50"
      >

        <svg
          width="20"
          height="20"
          viewBox="0 0 48 48"
          aria-hidden="true"
        >

          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />

          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.29 5.48-4.84 7.18l7.73 6C44.34 38.03 46.98 31.88 46.98 24.55z"
          />

          <path
            fill="#FBBC05"
            d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"
          />

          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6C30.03 37.64 27.28 38.5 24 38.5c-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48z"
          />

        </svg>


        {loading ? "Connecting..." : "Continue with Google"}
      </button>


      {error && (
        <p role="alert" className="mt-2 text-sm text-[#FF719E]">

          {error}
        </p>

      )}
    </div>

  );
}
