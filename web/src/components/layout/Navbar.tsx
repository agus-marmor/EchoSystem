
"use client";

import { Suspense } from "react";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

const links = [
  { href: "/", label: "Home" },
  { href: "/discover", label: "Discover" },
  { href: "/friends", label: "Friends" },
  { href: "/profile", label: "Profile" },
  { href: "/settings", label: "Settings" },
];

export default function Navbar() {
  return <Suspense fallback={<div className="min-h-22 border-b border-[#372B50] bg-[#0D0B12]" />}><NavbarContent /></Suspense>;
}

function NavbarContent() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();

  const user = session?.user;
  const displayName = user?.name || "Your account";
  const initial = displayName.charAt(0).toUpperCase();

  async function handleLogout() {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          router.push("/login");
          router.refresh();
        },
      },
    });
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[#372B50] bg-[#0D0B12]/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-22 max-w-360 items-center justify-between gap-6 px-5 md:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#372B50] text-[#D8FF73]">
            ◉
          </span>

          <span className="text-xl font-bold tracking-tight text-[#B69AFF] md:text-2xl">
            EchoSystem
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`text-sm font-medium transition-colors ${
                  active
                    ? "text-[#D8FF73]"
                    : "text-[#A39AAC] hover:text-[#F0EBF8]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <Link
            href="/surprise"
            aria-current={pathname === "/surprise" ? "page" : undefined}
            className={`rounded-full border px-5 py-2.5 text-sm font-bold transition-all ${
              pathname === "/surprise"
                ? "border-[#D8FF73] bg-[#D8FF73] text-[#0D0B12]"
                : "border-[#D8FF73]/50 bg-[#D8FF73]/10 text-[#D8FF73] hover:border-[#D8FF73] hover:bg-[#D8FF73] hover:text-[#0D0B12] hover:shadow-[0_0_20px_#D8FF7355]"
            }`}
          >
            ✦ Echo Shuffle
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          {user ? (
            <>
              <Link
                href="/profile"
                aria-label="View your profile"
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-[#8274B5] bg-[#372B50] font-semibold text-[#D8FF73] transition hover:border-[#D8FF73]"
              >
                {user.image ? (
                  <Image
                    src={user.image}
                    alt="Profile avatar"
                    width={44}
                    height={44}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initial
                )}
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="hidden rounded-xl border border-[#372B50] px-4 py-2 text-sm text-[#A39AAC] transition hover:border-[#B69AFF] hover:text-[#F0EBF8] lg:block"
              >
                Log out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl border border-[#8274B5] px-4 py-2 text-sm text-[#B69AFF] hover:bg-[#372B50]"
            >
              Log in
            </Link>
          )}
        </div>
      </div>

      {/* mobile navigation */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-center gap-5 overflow-x-auto border-t border-[#372B50] px-4 py-3 md:hidden"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`shrink-0 text-xs font-medium ${
              pathname === link.href
                ? "text-[#D8FF73]"
                : "text-[#A39AAC]"
            }`}
          >
            {link.label}
          </Link>
        ))}

        <Link
          href="/surprise"
          className="shrink-0 rounded-full border border-[#D8FF73]/50 bg-[#D8FF73]/10 px-3 py-1.5 text-xs font-bold text-[#D8FF73]"
        >
          ✦ Shuffle
        </Link>
      </nav>
    </header>
  );
}
