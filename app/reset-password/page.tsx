import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/accounts/password-reset-form";

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="p-10 text-center">Loading password reset…</main>}><ResetPasswordForm /></Suspense>;
}
