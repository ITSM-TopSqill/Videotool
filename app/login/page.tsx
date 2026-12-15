import { Suspense } from "react";
import { AccountShell } from "@/components/accounts/account-shell";
import { LoginForm } from "@/components/accounts/login-form";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AccountShell>
          <h1>Welcome back</h1>
          <p className="lead">Checking your sign-in…</p>
        </AccountShell>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
