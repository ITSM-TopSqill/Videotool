"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AccountShell } from "./account-shell";

export function OnboardingForm() {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("My Workspace");
  const [selectionType, setSelectionType] = useState<"GENERAL_BUSINESS" | "CUSTOM_INDUSTRY">("GENERAL_BUSINESS");
  const [customIndustryName, setCustomIndustryName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: organizationName, workspaceName, selectionType, customIndustryName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Your workspace could not be created.");
      router.push("/workspaces");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your workspace could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell eyebrow="Workspace setup">
      <h1>Set up your organization</h1>
      <p className="lead">Your organization is the account. Workspaces organize teams and brands under it.</p>
      <form style={{ marginTop: "1.35rem" }} onSubmit={submit}>
        <label className="oa-field" htmlFor="organization-name">
          Organization name
          <input id="organization-name" required minLength={2} maxLength={80} value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} />
        </label>
        <label className="oa-field" htmlFor="workspace-name">
          First workspace name
          <input id="workspace-name" required minLength={2} maxLength={80} value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} />
        </label>
        <fieldset style={{ marginTop: "1rem", border: 0, padding: 0 }}>
          <legend style={{ fontSize: "0.82rem", fontWeight: 650 }}>Industry preference</legend>
          <label className="oa-card" style={{ display: "flex", gap: "0.75rem", marginTop: "0.65rem", cursor: "pointer", padding: "0.85rem" }}>
            <input type="radio" name="industry-choice" value="GENERAL_BUSINESS" checked={selectionType === "GENERAL_BUSINESS"} onChange={() => setSelectionType("GENERAL_BUSINESS")} />
            <span>
              <strong style={{ display: "block", fontSize: "0.85rem" }}>General Business</strong>
              <span style={{ display: "block", marginTop: "0.25rem", fontSize: "0.75rem", color: "var(--oa-muted)" }}>Universal tools without an industry pack.</span>
            </span>
          </label>
          <label className="oa-card" style={{ display: "flex", gap: "0.75rem", marginTop: "0.55rem", cursor: "pointer", padding: "0.85rem" }}>
            <input type="radio" name="industry-choice" value="CUSTOM_INDUSTRY" checked={selectionType === "CUSTOM_INDUSTRY"} onChange={() => setSelectionType("CUSTOM_INDUSTRY")} />
            <span>
              <strong style={{ display: "block", fontSize: "0.85rem" }}>Custom Industry</strong>
              <span style={{ display: "block", marginTop: "0.25rem", fontSize: "0.75rem", color: "var(--oa-muted)" }}>Name any industry — no prebuilt pack required.</span>
            </span>
          </label>
        </fieldset>
        {selectionType === "CUSTOM_INDUSTRY" ? (
          <label className="oa-field" htmlFor="custom-industry">
            Your industry
            <input id="custom-industry" required minLength={2} maxLength={80} value={customIndustryName} onChange={(event) => setCustomIndustryName(event.target.value)} placeholder="For example, renewable energy" />
          </label>
        ) : null}
        {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.85rem" }}>{error}</p> : null}
        <button type="submit" disabled={busy} className="oa-btn oa-btn-primary" style={{ width: "100%", marginTop: "1rem", padding: "0.85rem 1rem" }}>
          {busy ? "Creating workspace…" : "Create organization and workspace"}
        </button>
      </form>
    </AccountShell>
  );
}
