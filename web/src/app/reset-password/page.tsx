
import { Suspense } from "react";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-6">

          <p className="text-[#A39AAC]">
Loading...</p>

        </main>

      }
    >

      <ResetPasswordForm />

    </Suspense>

  );
}
