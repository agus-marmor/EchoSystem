
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Checkbox } from "@heroui/react";
import { authClient } from "@/lib/auth-client";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>
) {
    e.preventDefault();
    setError("");
    setVerificationSent(false);
    setNeedsVerification(false);
    setLoading(true);

    // send the login information to better auth
    try {
      const result = await authClient.signIn.email({
        email,
        password,
      });

      if (result.error) {
        const message = result.error.message || "Login failed";

        setError(message);

        // show the resend option for unverified accounts
        if (
          result.error.code === "EMAIL_NOT_VERIFIED" ||
          message.toLowerCase().includes("email not verified")
        ) {
          setNeedsVerification(true);
        }

        return;
      }

      // only go home after a successful login
      router.push("/");
      router.refresh();
    } catch {
      setError("Could not connect to the server");
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    if (!email || resending) return;

    setError("");
    setVerificationSent(false);
    setResending(true);

    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: `${window.location.origin}/login`,
      });

      if (result.error) {
        setError("Could not send verification email. Please try again.");
        return;
      }

      setNeedsVerification(false);
      setVerificationSent(true);
    } catch {
      setError("Could not connect to the server");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">

      <div className="w-full max-w-md rounded-3xl bg-[#181420] p-8">

        <Link href="/" className="text-3xl font-bold text-[#B69AFF]">

          EchoSystem
        </Link>


        <h1 className="mt-8 text-3xl font-semibold">

          Welcome back
        </h1>


        <p className="mt-2 text-[#A39AAC]">

          Log in to find your frequency.
        </p>


        <form onSubmit={handleLogin} className="mt-8 space-y-5">

          <div>

            <label htmlFor="email" className="mb-2 block text-sm">

              Email
            </label>

            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="auth-input"
              value={email}
              onChange={(e) =>
 {
                setEmail(e.target.value);
                setNeedsVerification(false);
                setVerificationSent(false);
                setError("");
              }}
              placeholder="you@example.com"
            />

          </div>


          <div>

            <label htmlFor="password" className="mb-2 block text-sm">

              Password
            </label>

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              className="auth-input"
              value={password}
              onChange={(e) =>
 setPassword(e.target.value)}
              placeholder="Enter your password"
            />

          </div>


          <div className="flex items-center justify-between gap-4">

            <Checkbox
              isSelected={showPassword}
              onChange={setShowPassword}
            >

              <Checkbox.Content>

                <Checkbox.Control>

                  <Checkbox.Indicator />

                </Checkbox.Control>

                <span className="text-sm text-[#A39AAC]">

                  Show password
                </span>

              </Checkbox.Content>

            </Checkbox>


            <Link
              href="/forgot-password"
              className="shrink-0 text-sm text-[#B69AFF] hover:text-[#D8FF73] hover:underline"
            >

              Forgot password?
            </Link>

          </div>


          {error && (
            <p role="alert" className="text-sm text-[#FF719E]">

              {error}
            </p>

          )}

          {needsVerification && (
            <div className="space-y-2">

              <p className="text-sm text-[#A39AAC]">

                Your email needs to be verified before you can
                log in. Check your inbox for a verification link.
              </p>


              <button
                type="button"
                onClick={resendVerification}
                disabled={resending}
                className="text-sm font-medium text-[#B69AFF] hover:text-[#D8FF73] hover:underline disabled:opacity-50"
              >

                {resending
                  ? "Sending verification email..."
                  : "Resend verification email"}
              </button>

            </div>

          )}

          {verificationSent && (
            <div className="space-y-2">

              <p role="status" className="text-sm text-[#D8FF73]">

                If this email is eligible, a verification link
                will be sent.
              </p>


              {process.env.NODE_ENV === "development" && (
                <p className="text-sm text-[#A39AAC]">

                  For local development, check{" "}
                  <a
                    href="http://localhost:8025"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#B69AFF] hover:underline"
                  >

                    Mailpit
                  </a>

                  .
                </p>

              )}
            </div>

          )}

          <button
            type="submit"
            disabled={loading || resending}
            className="auth-button"
          >

            {loading ? "Logging in..." : "Log in"}
          </button>

        </form>


        <div className="my-6 flex items-center gap-3">

          <div className="h-px flex-1 bg-[#372B50]" />

          <span className="text-xs text-[#A39AAC]">
or</span>

          <div className="h-px flex-1 bg-[#372B50]" />

        </div>


        <GoogleLoginButton />


        <p className="mt-6 text-center text-sm text-[#A39AAC]">

          New to EchoSystem?{" "}
          <Link
            href="/register"
            className="text-[#B69AFF] hover:underline"
          >

            Create an account
          </Link>

        </p>

      </div>

    </main>

  );
}
