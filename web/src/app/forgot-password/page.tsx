
"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleResetRequest(
    e: React.FormEvent<HTMLFormElement>

  ) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (result.error) {
        setError("Could not process your request. Please try again.");
        return;
      }

      setSuccess(true);
    } catch {
      setError("Could not connect to the server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">

      <div className="w-full max-w-md rounded-3xl bg-[#181420] p-8">

        <Link href="/" className="text-3xl font-bold text-[#B69AFF]">

          EchoSystem
        </Link>


        <h1 className="mt-8 text-3xl font-semibold">

          Forgot your password?
        </h1>


        <p className="mt-2 text-[#A39AAC]">

          Enter your email and we&apos;ll send you a link to get
          back into your account.
        </p>


        {success ? (
          <div className="mt-8 space-y-5">

            <p role="status" className="text-[#D8FF73]">

              If an account exists with this email, you&apos;ll
              receive a password reset link.
            </p>


            <p className="text-sm text-[#A39AAC]">

              Check your inbox and spam folder. The link expires
              after one hour.
            </p>


            {process.env.NODE_ENV === "development" && (
              <p className="text-sm text-[#A39AAC]">

                For local development, check{" "}
                <a
                  href="http://localhost:8025"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#B69AFF] underline"
                >

                  Mailpit
                </a>

                .
              </p>

            )}

            <button
              type="button"
              className="auth-button"
              onClick={() =>
 {
                setSuccess(false);
                setError("");
              }}
            >

              Try another email
            </button>

          </div>

        ) : (
          <form
            onSubmit={handleResetRequest}
            className="mt-8 space-y-5"
          >

            <div>

              <label htmlFor="email" className="mb-2 block text-sm">

                Email
              </label>

              <input
                id="email"
                type="email"
                className="auth-input"
                value={email}
                onChange={(e) =>
 setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@example.com"
              />

            </div>

            {error && (
              <p role="alert" className="text-sm text-[#FF719E]">

                {error}
              </p>

            )}

            <button
              type="submit"
              className="auth-button"
              disabled={loading}
            >

              {loading ? "Sending..." : "Send reset link"}
            </button>

          </form>

        )}

        <p className="mt-6 text-center text-sm text-[#A39AAC]">

          Remember your password?{" "}
          <Link href="/login" className="text-[#B69AFF]">

            Back to login
          </Link>

        </p>

      </div>

    </main>

  );
}
