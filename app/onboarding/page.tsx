import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/accounts/account-shell";
import { OnboardingForm } from "@/components/accounts/onboarding-form";
import { getAuth } from "@/lib/auth";

export default function OnboardingPage() {
  return <Suspense fallback={<AccountShell><p className="mt-8 text-sm text-slate-600">Checking your sign-in…</p></AccountShell>}><OnboardingGate /></Suspense>;
}

async function OnboardingGate() {
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session?.user) redirect("/login");
  return <OnboardingForm />;
}
