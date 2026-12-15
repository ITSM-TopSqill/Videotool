"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { AccountShell } from "./account-shell";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/workspaces";
  return value;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const { data: session, isPending } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isPending && session?.user) router.replace(nextPath);
  }, [isPending, session?.user, router, nextPath]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password, callbackURL: nextPath });
      if (result.error) throw new Error(result.error.message ?? "Sign in failed. Check your details and try again.");
      router.push(nextPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed. Check your details and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (isPending || session?.user) {
    return (
      <AccountShell>
        <h1>Welcome back</h1>
        <p className="lead">You are already signed in. Opening your workspace…</p>
      </AccountShell>
    );
  }

  return (
    <AccountShell>
      <h1>Welcome back</h1>
      <p className="lead">Sign in to open your workspace and create Video, Image, Audio, Character, and World projects.</p>
      <form style={{ marginTop: "1.35rem" }} onSubmit={submit}>
        <label className="oa-field" htmlFor="login-email">
          Email address
          <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="oa-field" htmlFor="login-password">
          Password
          <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <div style={{ textAlign: "right", marginTop: "0.65rem" }}>
          <Link href="/forgot-password" className="oa-link" style={{ fontSize: "0.82rem" }}>Forgot password?</Link>
        </div>
        {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.85rem" }}>{error}</p> : null}
        <button type="submit" disabled={busy} className="oa-btn oa-btn-primary" style={{ width: "100%", marginTop: "1rem", padding: "0.85rem 1rem" }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="oa-auth-footer">
        New here? <Link href="/register" className="oa-link">Create an account</Link>
      </p>
    </AccountShell>
  );
}
