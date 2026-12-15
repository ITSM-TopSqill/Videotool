import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/accounts/account-shell";
import { WorkspaceManager } from "@/components/accounts/workspace-manager";
import { getAuth } from "@/lib/auth";

export default function WorkspacesPage() {
  return <Suspense fallback={<AccountShell><p className="mt-8 text-sm text-slate-600">Checking your sign-in…</p></AccountShell>}><WorkspaceGate /></Suspense>;
}

async function WorkspaceGate() {
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session?.user) redirect("/login");
  return <WorkspaceManager />;
}
