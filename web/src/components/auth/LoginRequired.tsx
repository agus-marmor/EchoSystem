"use client";

import Link from "next/link";

export default function LoginRequired() {
  return (
    <main className="flex min-h-[calc(100vh-88px)] items-center justify-center bg-[#0D0B12] px-5 py-12 text-[#F0EBF8]">
      <section className="w-full max-w-lg rounded-3xl border border-[#372B50] bg-[#181420] p-8 text-center shadow-[0_25px_80px_#0005] sm:p-10">
        <div className="text-4xl text-[#D8FF73]" aria-hidden="true">◉</div>
        <h1 className="mt-3 text-4xl font-bold text-[#B69AFF]">EchoSystem</h1>
        <p className="my-6 text-sm leading-7 text-[#A39AAC]">
          Discover music worth sharing. Your frequency starts here.
        </p>
        <Link href="/login" className="inline-flex w-full justify-center rounded-xl bg-[#B69AFF] px-6 py-3 font-semibold text-[#0D0B12] transition hover:bg-[#D8FF73]">
          Get started
        </Link>
      </section>
    </main>
  );
}
