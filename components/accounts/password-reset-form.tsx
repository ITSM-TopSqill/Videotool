"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { AccountShell } from "./account-shell";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/reset-password" });
      if (result.error) throw new Error(result.error.message ?? "The request could not be completed.");
      setMessage("If the account exists, password reset instructions will be sent. In local development, check the server terminal for the reset link.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell>
      <h1>Reset your password</h1>
      <p className="lead">Enter your account email and we will send a reset link if an account matches.</p>
      <form style={{ marginTop: "1.35rem" }} onSubmit={submit}>
        <label className="oa-field" htmlFor="reset-email">
          Email address
          <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {message ? <p className="oa-alert oa-alert-ok" role="status" style={{ marginTop: "0.85rem" }}>{message}</p> : null}
        {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.85rem" }}>{error}</p> : null}
        <button type="submit" disabled={busy} className="oa-btn oa-btn-primary" style={{ width: "100%", marginTop: "1rem", padding: "0.85rem 1rem" }}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <p className="oa-auth-footer"><Link href="/login" className="oa-link">Back to sign in</Link></p>
    </AccountShell>
  );
}

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setError("This reset link is missing its security token. Request a new link.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) throw new Error(result.error.message ?? "The password could not be changed.");
      setMessage("Your password has been changed. You can now sign in.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The password could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell>
      <h1>Choose a new password</h1>
      <p className="lead">Use at least 12 characters.</p>
      <form style={{ marginTop: "1.35rem" }} onSubmit={submit}>
        <label className="oa-field" htmlFor="new-password">
          New password
          <input id="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {message ? (
          <p className="oa-alert oa-alert-ok" role="status" style={{ marginTop: "0.85rem" }}>
            {message}{" "}
            <Link href="/login" className="oa-link">Sign in</Link>
          </p>
        ) : null}
        {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.85rem" }}>{error}</p> : null}
        <button type="submit" disabled={busy} className="oa-btn oa-btn-primary" style={{ width: "100%", marginTop: "1rem", padding: "0.85rem 1rem" }}>
          {busy ? "Updating…" : "Change password"}
        </button>
      </form>
    </AccountShell>
  );
}
