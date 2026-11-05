
"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Checkbox } from "@heroui/react";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>
) {
    e.preventDefault();
    setError("");

    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: `${window.location.origin}/login`,
      });

      if (result.error) {
        // don't reveal whether the email already exists
        if (
          result.error.code === "USER_ALREADY_EXISTS" ||
          result.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
        ) {
          setSuccess(true);
          return;
        }

        setError(result.error.message || "Registration failed");
        return;
      }

      setSuccess(true);
    } catch {
      setError("Could not connect to the server");
    } finally {
      setLoading(false);
    }
  }

  function resetRegistration() {
    setSuccess(false);
    setError("");
    setEmail("");
    setPassword("");
    setConfirm("");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">

      <div className="w-full max-w-md rounded-3xl bg-[#181420] p-8">

        <Link
          href="/"
          className="text-3xl font-bold text-[#B69AFF]"
        >

          EchoSystem
        </Link>


        <h1 className="mt-8 text-3xl font-semibold">

          Join the frequency
        </h1>


        <p className="mt-2 text-[#A39AAC]">

          Create your account and discover new music.
        </p>


        {success ? (
          <div className="mt-8 space-y-4">

            <p role="status" className="text-[#D8FF73]">

              If this email is eligible for registration,
              you&apos;ll receive a verification email.
            </p>


            <p className="text-sm text-[#A39AAC]">

              Already have an account?{" "}
              <Link
                href="/login"
                className="text-[#B69AFF] hover:underline"
              >

                Log in
              </Link>

              {" "}or{" "}
              <Link
                href="/forgot-password"
                className="text-[#B69AFF] hover:underline"
              >

                reset your password
              </Link>

              .
            </p>


            {process.env.NODE_ENV === "development" && (
              <p className="text-sm text-[#A39AAC]">

                For local development, open Mailpit at{" "}
                <a
                  href="http://localhost:8025"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#B69AFF] underline"
                >

                  http://localhost:8025
                </a>

                .
              </p>

            )}

            <button
              type="button"
              className="auth-button"
              onClick={resetRegistration}
            >

              Try another registration
            </button>

          </div>

        ) : (
          <>

            <form
              onSubmit={handleRegister}
              className="mt-8 space-y-4"
            >

              <div>

                <label
                  htmlFor="name"
                  className="mb-2 block text-sm"
                >

                  Display name
                </label>

                <input
                  id="name"
                  className="auth-input"
                  value={name}
                  onChange={(e) =>
 setName(e.target.value)}
                  required
                  maxLength={80}
                  placeholder="Your name"
                />

              </div>


              <div>

                <label
                  htmlFor="email"
                  className="mb-2 block text-sm"
                >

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


              <div>

                <label
                  htmlFor="password"
                  className="mb-2 block text-sm"
                >

                  Password
                </label>

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  className="auth-input"
                  value={password}
                  onChange={(e) =>
 setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Create a password"
                />

              </div>


              <div>

                <label
                  htmlFor="confirm"
                  className="mb-2 block text-sm"
                >

                  Confirm password
                </label>

                <input
                  id="confirm"
                  type={showPassword ? "text" : "password"}
                  className="auth-input"
                  value={confirm}
                  onChange={(e) =>
 setConfirm(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                />

              </div>


              <Checkbox
                isSelected={showPassword}
                onChange={setShowPassword}
              >

                <Checkbox.Content>

                  <Checkbox.Control>

                    <Checkbox.Indicator />

                  </Checkbox.Control>

                  <span className="text-sm text-[#A39AAC]">

                    Show passwords
                  </span>

                </Checkbox.Content>

              </Checkbox>


              {error && (
                <p
                  role="alert"
                  className="text-sm text-[#FF719E]"
                >

                  {error}
                </p>

              )}

              <button
                className="auth-button"
                type="submit"
                disabled={loading}
              >

                {loading ? "Creating account..." : "Register"}
              </button>

            </form>


            <div className="my-6 flex items-center gap-3">

              <div className="h-px flex-1 bg-[#372B50]" />

              <span className="text-xs text-[#A39AAC]">

                or
              </span>

              <div className="h-px flex-1 bg-[#372B50]" />

            </div>


            <GoogleLoginButton />


            <p className="mt-6 text-center text-sm text-[#A39AAC]">

              Already have an account?{" "}
              <Link
                href="/login"
                className="text-[#B69AFF] hover:underline"
              >

                Log in
              </Link>

            </p>

          </>

        )}
      </div>

    </main>

  );
}
