"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { AccountShell } from "./account-shell";

export function RegisterForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: "/onboarding",
      });
      if (result.error) throw new Error(result.error.message ?? "Registration could not be completed.");
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Registration could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell>
      <h1>Create your account</h1>
      <p className="lead">Start free — then set up your organization and first creative workspace.</p>
      {sent ? (
        <div className="oa-alert oa-alert-ok" role="status" style={{ marginTop: "1.25rem" }}>
          <strong>Account created</strong>
          <p style={{ margin: "0.35rem 0 0" }}>Local console email mode is on — you can sign in now. (In production, a verification link would go to {email}.)</p>
          <Link className="oa-link" href="/login" style={{ display: "inline-block", marginTop: "0.75rem" }}>Continue to sign in</Link>
        </div>
      ) : (
        <form style={{ marginTop: "1.35rem" }} onSubmit={submit}>
          <label className="oa-field" htmlFor="register-name">
            Your name
            <input id="register-name" autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="oa-field" htmlFor="register-email">
            Email address
            <input id="register-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="oa-field" htmlFor="register-password">
            Password
            <input id="register-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
            <span style={{ display: "block", marginTop: "0.35rem", fontSize: "0.72rem", fontWeight: 400, color: "var(--oa-faint)" }}>Use at least 12 characters.</span>
          </label>
          {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.85rem" }}>{error}</p> : null}
          <button type="submit" disabled={busy} className="oa-btn oa-btn-primary" style={{ width: "100%", marginTop: "1rem", padding: "0.85rem 1rem" }}>
            {busy ? "Creating account…" : "Create account"}
          </button>
        </form>
      )}
      <p className="oa-auth-footer">
        Already have an account? <Link href="/login" className="oa-link">Sign in</Link>
      </p>
    </AccountShell>
  );
}
