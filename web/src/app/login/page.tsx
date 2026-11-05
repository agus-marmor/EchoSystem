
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

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    // send the login information to better auth
    try {
      const result = await authClient.signIn.email({
        email,
        password,
      });

      if (result.error) {
        setError(result.error.message || "Login failed");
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
              onChange={(e) => setEmail(e.target.value)}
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
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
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
                Show password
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
            disabled={loading}
            className="auth-button"
          >
            {loading ? "Logging in..." : "Log in"}
          </button>
        </form>

        
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#372B50]" />
          <span className="text-xs text-[#A39AAC]">or</span>
          <div className="h-px flex-1 bg-[#372B50]" />
        </div>

        <GoogleLoginButton />


        <p className="mt-6 text-center text-sm text-[#A39AAC]">
          New to echo?{" "}
          <Link href="/register" className="text-[#B69AFF]">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
