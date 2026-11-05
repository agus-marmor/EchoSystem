
"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Checkbox } from "@heroui/react";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const tokenError = searchParams.get("error");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleReset(
    e: React.FormEvent<HTMLFormElement>

  ) {
    e.preventDefault();
    setError("");

    if (!token || tokenError) {
      setError("Invalid or expired reset link.");
      return;
    }

    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (result.error) {
        setError(
          "Could not reset your password. The link may have expired."
        );
        return;
      }

      setPassword("");
      setConfirm("");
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

          Reset your password
        </h1>


        <p className="mt-2 text-[#A39AAC]">

          Set a new password and get back to discovering music.
        </p>


        {success ? (
          <div className="mt-8 space-y-5">

            <p role="status" className="text-[#D8FF73]">

              Your password has been updated successfully.
            </p>


            <p className="text-sm text-[#A39AAC]">

              You can now log in using your new password.
            </p>


            <Link
              href="/login"
              className="auth-button flex items-center justify-center"
            >

              Go to login
            </Link>

          </div>

        ) : !token || tokenError ? (
          <div className="mt-8 space-y-5">

            <p role="alert" className="text-[#FF719E]">

              This password reset link is invalid or expired.
            </p>


            <Link
              href="/forgot-password"
              className="auth-button flex items-center justify-center"
            >

              Request a new link
            </Link>

          </div>

        ) : (
          <form onSubmit={handleReset} className="mt-8 space-y-5">

            <div>

              <label htmlFor="password" className="mb-2 block text-sm">

                New password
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
                maxLength={128}
                autoComplete="new-password"
                placeholder="Create a new password"
              />

            </div>


            <div>

              <label htmlFor="confirm" className="mb-2 block text-sm">

                Confirm new password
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
                maxLength={128}
                autoComplete="new-password"
                placeholder="Repeat your new password"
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
              <p role="alert" className="text-sm text-[#FF719E]">

                {error}
              </p>

            )}

            <button
              type="submit"
              className="auth-button"
              disabled={loading}
            >

              {loading ? "Updating..." : "Reset password"}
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
