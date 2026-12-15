"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { VIDEO_PRODUCT_FOCUS } from "@/lib/product-focus";
import { BrandManager } from "./brand-manager";
import { PageNavActions } from "@/components/navigation/page-nav-actions";

type IndustryPreference = {
  selectionType: "GENERAL_BUSINESS" | "CUSTOM_INDUSTRY" | "INDUSTRY_PACK";
  customIndustryName: string | null;
  industryPackId: string | null;
};

type Workspace = { id: string; name: string; industry: IndustryPreference | null };
type Organization = { id: string; name: string; role: "OWNER" | "ADMIN" | "MEMBER"; workspaces: Workspace[] };
type IndustryChoice = { selectionType: "GENERAL_BUSINESS" | "CUSTOM_INDUSTRY"; customIndustryName?: string };

const LAST_WORKSPACE_KEY = "uas:last-workspace";

type LastWorkspace = { organizationId: string; workspaceId: string };

function workspaceHref(organizationId: string, workspaceId: string) {
  return `/?organization=${encodeURIComponent(organizationId)}&workspace=${encodeURIComponent(workspaceId)}`;
}

function readLastWorkspace(): LastWorkspace | null {
  try {
    const raw = localStorage.getItem(LAST_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastWorkspace;
    if (!parsed?.organizationId || !parsed?.workspaceId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function rememberWorkspace(organizationId: string, workspaceId: string) {
  try {
    localStorage.setItem(LAST_WORKSPACE_KEY, JSON.stringify({ organizationId, workspaceId }));
  } catch {
    /* ignore quota / private mode */
  }
}

async function sendJson(url: string, method: "POST" | "PATCH", body: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
  return result;
}

function IndustryEditor({
  organizationId,
  workspace,
  onSaved,
}: {
  organizationId: string;
  workspace: Workspace;
  onSaved: () => void;
}) {
  const initialCustom = workspace.industry?.selectionType === "CUSTOM_INDUSTRY";
  const [selectionType, setSelectionType] = useState<IndustryChoice["selectionType"]>(initialCustom ? "CUSTOM_INDUSTRY" : "GENERAL_BUSINESS");
  const [customIndustryName, setCustomIndustryName] = useState(workspace.industry?.customIndustryName ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/organizations/${organizationId}/workspaces/${workspace.id}/industry`, "PATCH", { selectionType, customIndustryName });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The preference could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="oa-card" style={{ marginTop: "0.75rem", padding: "0.75rem" }} onSubmit={save}>
      <p className="oa-rail-label" style={{ marginTop: 0 }}>Industry preference</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem", fontSize: "0.82rem", marginTop: "0.45rem" }}>
        <label style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}><input type="radio" checked={selectionType === "GENERAL_BUSINESS"} onChange={() => setSelectionType("GENERAL_BUSINESS")} /> General Business</label>
        <label style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}><input type="radio" checked={selectionType === "CUSTOM_INDUSTRY"} onChange={() => setSelectionType("CUSTOM_INDUSTRY")} /> Custom Industry</label>
      </div>
      {selectionType === "CUSTOM_INDUSTRY" ? (
        <input
          aria-label={`Custom industry for ${workspace.name}`}
          required
          minLength={2}
          maxLength={80}
          value={customIndustryName}
          onChange={(event) => setCustomIndustryName(event.target.value)}
          placeholder="Enter an industry"
          style={{ marginTop: "0.55rem", width: "100%" }}
        />
      ) : null}
      {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.55rem" }}>{error}</p> : null}
      <button type="submit" disabled={busy} className="oa-btn" style={{ marginTop: "0.55rem" }}>{busy ? "Saving…" : "Save preference"}</button>
    </form>
  );
}

export function WorkspaceManager() {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newWorkspaceNames, setNewWorkspaceNames] = useState<Record<string, string>>({});
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoOpening, setAutoOpening] = useState(VIDEO_PRODUCT_FOCUS);
  const [lastWorkspace, setLastWorkspace] = useState<LastWorkspace | null>(null);

  const flatWorkspaces = useMemo(
    () =>
      organizations.flatMap((organization) =>
        organization.workspaces.map((workspace) => ({
          organizationId: organization.id,
          organizationName: organization.name,
          role: organization.role,
          workspace,
        })),
      ),
    [organizations],
  );
  const preferredWorkspaceOrganization = lastWorkspace
    ? organizations.find((organization) => organization.id === lastWorkspace.organizationId)
    : undefined;
  const workspaceCreationOrganization = preferredWorkspaceOrganization && preferredWorkspaceOrganization.role !== "MEMBER"
    ? preferredWorkspaceOrganization
    : organizations.find((organization) => organization.role !== "MEMBER");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/account/organizations", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Your workspaces could not be loaded.");
      setOrganizations(result.organizations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your workspaces could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (VIDEO_PRODUCT_FOCUS) setLastWorkspace(readLastWorkspace());
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/account/organizations", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Your workspaces could not be loaded.");
        if (active) setOrganizations(result.organizations);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Your workspaces could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!VIDEO_PRODUCT_FOCUS || loading || error) {
      if (!loading) setAutoOpening(false);
      return;
    }

    // Only skip the picker when there is exactly one workspace — keep multi-workspace choice visible.
    if (flatWorkspaces.length === 1) {
      const only = flatWorkspaces[0];
      rememberWorkspace(only.organizationId, only.workspace.id);
      router.replace(workspaceHref(only.organizationId, only.workspace.id));
      return;
    }

    setAutoOpening(false);
  }, [loading, error, flatWorkspaces, router]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>, organizationId: string, requestedName?: string) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const name = requestedName ?? newWorkspaceNames[organizationId] ?? "";
      await sendJson(`/api/organizations/${organizationId}/workspaces`, "POST", { name });
      setNewWorkspaceNames((current) => ({ ...current, [organizationId]: "" }));
      setNewWorkspaceName("");
      setCreateWorkspaceOpen(false);
      setNotice(VIDEO_PRODUCT_FOCUS ? "Workspace created. Open it to start Video." : "Workspace created with a General Business preference. You can change it below.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The workspace could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/login");
  }

  function openWorkspace(organizationId: string, workspaceId: string) {
    rememberWorkspace(organizationId, workspaceId);
    router.push(workspaceHref(organizationId, workspaceId));
  }

  if (VIDEO_PRODUCT_FOCUS) {
    return (
      <main className="oa-app" style={{ minHeight: "100vh", padding: "clamp(1.25rem, 5vh, 3.5rem) clamp(1rem, 4vw, 3rem) 2.5rem" }}>
        <div className="oa-workspace-layout">
          <div className="oa-workspace-content">
          <header className="oa-workspace-header">
            <div>
              <p style={{ margin: 0, fontSize: "0.65rem", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--oa-faint)", fontWeight: 700 }}>Universal AI Studio</p>
              <h1 style={{ margin: "0.45rem 0 0", fontSize: "1.85rem", fontWeight: 800, letterSpacing: "-0.03em" }}>Choose a workspace</h1>
              <p style={{ margin: "0.45rem 0 0", color: "var(--oa-muted)", fontSize: "0.9rem" }}>
                Open a workspace to continue in Video Studio.
              </p>
            </div>
            <div className="oa-workspace-header-actions">
              <PageNavActions />
              <button type="button" onClick={() => { setError(""); setNewWorkspaceName(""); setCreateWorkspaceOpen(true); }} disabled={loading || !workspaceCreationOrganization} className="oa-btn oa-btn-primary">New workspace</button>
              <button type="button" onClick={signOut} className="oa-btn oa-btn-ghost">Sign out</button>
            </div>
          </header>

          {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "1.15rem" }}>{error}</p> : null}
          {notice ? <p className="oa-alert oa-alert-ok" role="status" style={{ marginTop: "1.15rem" }}>{notice}</p> : null}

          {loading || autoOpening ? (
            <p className="oa-card" style={{ marginTop: "1.25rem", color: "var(--oa-muted)" }} role="status">
              {autoOpening ? "Opening Video Studio…" : "Loading your workspaces…"}
            </p>
          ) : flatWorkspaces.length === 0 ? (
            <div className="oa-card" style={{ marginTop: "1.25rem" }}>
              {workspaceCreationOrganization ? (
                <>
                  <h2 style={{ margin: 0, fontSize: "1.1rem" }}>No workspaces yet</h2>
                  <p style={{ color: "var(--oa-muted)" }}>Create a workspace to start using Video Studio.</p>
                </>
              ) : (
                <>
                  <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Finish setting up your account</h2>
                  <p style={{ color: "var(--oa-muted)" }}>Complete signup to create your organization and first workspace.</p>
                  <Link href="/onboarding" className="oa-btn oa-btn-primary" style={{ marginTop: "0.85rem" }}>Continue setup</Link>
                </>
              )}
            </div>
          ) : (
            <div id="workspace-list" style={{ marginTop: "1.25rem", display: "grid", gap: "0.75rem" }}>
              <section aria-label="Your workspaces" className="oa-workspace-grid">
                {flatWorkspaces.map((item) => {
                  const isLastWorkspace = lastWorkspace?.organizationId === item.organizationId && lastWorkspace.workspaceId === item.workspace.id;
                  return (
                    <article
                      key={`${item.organizationId}:${item.workspace.id}`}
                      className="oa-card oa-workspace-tile"
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                        <div>
                          <h2 style={{ margin: 0, fontSize: "0.98rem", overflowWrap: "anywhere" }}>{item.workspace.name}</h2>
                          <p style={{ margin: "0.25rem 0 0", color: "var(--oa-muted)", fontSize: "0.75rem", overflowWrap: "anywhere" }}>{item.organizationName}</p>
                        </div>
                        {isLastWorkspace ? <span style={{ color: "var(--oa-faint)", fontSize: "0.7rem", whiteSpace: "nowrap" }}>Recent</span> : null}
                      </div>
                      <button
                        type="button"
                        className="oa-btn oa-btn-primary"
                        style={{ justifyContent: "center", marginTop: "auto", padding: "0.5rem 0.65rem", fontSize: "0.78rem" }}
                        onClick={() => openWorkspace(item.organizationId, item.workspace.id)}
                      >
                        Open workspace
                      </button>
                    </article>
                  );
                })}
              </section>

            </div>
          )}

          {createWorkspaceOpen && workspaceCreationOrganization ? (
            <div className="oa-workspace-modal-backdrop">
              <section className="oa-workspace-modal" role="dialog" aria-modal="true" aria-labelledby="create-workspace-title">
                <button type="button" className="oa-workspace-modal-close" aria-label="Close" onClick={() => setCreateWorkspaceOpen(false)}>×</button>
                <p style={{ margin: 0, fontSize: "0.65rem", letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--oa-faint)", fontWeight: 700 }}>Video Studio</p>
                <h2 id="create-workspace-title" style={{ margin: "0.4rem 2rem 0 0", fontSize: "1.35rem" }}>Create a workspace</h2>
                <p style={{ margin: "0.45rem 0 1rem", color: "var(--oa-muted)", fontSize: "0.85rem" }}>Enter a name. It will be added to your existing organization.</p>
                <form onSubmit={(event) => void createWorkspace(event, workspaceCreationOrganization.id, newWorkspaceName)}>
                  <label style={{ display: "grid", gap: "0.4rem", fontSize: "0.82rem", fontWeight: 650 }}>
                    Workspace name
                    <input
                      autoFocus
                      required
                      minLength={2}
                      maxLength={80}
                      value={newWorkspaceName}
                      onChange={(event) => setNewWorkspaceName(event.target.value)}
                      placeholder="e.g. Real Estate Videos"
                      aria-label="Workspace name"
                    />
                  </label>
                  {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "0.7rem" }}>{error}</p> : null}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.55rem", marginTop: "1rem" }}>
                    <button type="button" className="oa-btn oa-btn-ghost" onClick={() => setCreateWorkspaceOpen(false)}>Cancel</button>
                    <button type="submit" disabled={busy || newWorkspaceName.trim().length < 2} className="oa-btn oa-btn-primary">{busy ? "Creating…" : "Create workspace"}</button>
                  </div>
                </form>
              </section>
            </div>
          ) : null}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="oa-app" style={{ padding: "1.5rem 1rem 2.5rem" }}>
      <div style={{ maxWidth: "64rem", margin: "0 auto" }}>
        <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start" }}>
          <div>
            <p style={{ margin: 0, fontSize: "0.65rem", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--oa-faint)", fontWeight: 700 }}>Universal AI Studio</p>
            <h1 style={{ margin: "0.45rem 0 0", fontSize: "1.85rem", fontWeight: 800, letterSpacing: "-0.03em" }}>Organizations and workspaces</h1>
            <p style={{ margin: "0.45rem 0 0", color: "var(--oa-muted)", fontSize: "0.9rem", maxWidth: "36rem" }}>One account, many orgs. Open a workspace to reach Video, Image, Script, and Design.</p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <PageNavActions />
            <button type="button" onClick={signOut} className="oa-btn oa-btn-ghost">Sign out</button>
          </div>
        </header>

        {error ? <p className="oa-alert oa-alert-error" role="alert" style={{ marginTop: "1.15rem" }}>{error}</p> : null}
        {notice ? <p className="oa-alert oa-alert-ok" role="status" style={{ marginTop: "1.15rem" }}>{notice}</p> : null}

        {loading ? (
          <p className="oa-card" style={{ marginTop: "1.25rem", color: "var(--oa-muted)" }}>Loading your organizations…</p>
        ) : organizations.length === 0 ? (
          <div className="oa-card" style={{ marginTop: "1.25rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Finish setting up your first organization</h2>
            <p>Choose General Business or a Custom Industry — both work without an industry pack.</p>
            <Link href="/onboarding" className="oa-btn oa-btn-primary" style={{ marginTop: "0.85rem" }}>Continue onboarding</Link>
          </div>
        ) : (
          <div style={{ marginTop: "1.25rem", display: "grid", gap: "1rem" }}>
            {organizations.map((organization) => (
              <section key={organization.id} className="oa-card">
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.75rem" }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: "1.2rem" }}>{organization.name}</h2>
                    <p style={{ margin: "0.35rem 0 0", color: "var(--oa-muted)", fontSize: "0.85rem" }}>Role: <strong>{organization.role.toLowerCase()}</strong></p>
                  </div>
                  <span className="oa-btn oa-btn-ghost" style={{ pointerEvents: "none" }}>Organization</span>
                </div>
                <div style={{ marginTop: "1rem", display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))" }}>
                  {organization.workspaces.map((workspace) => (
                    <article key={workspace.id} className="oa-stat">
                      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
                        <h3 style={{ margin: 0, fontSize: "1rem" }}>{workspace.name}</h3>
                        <Link
                          href={workspaceHref(organization.id, workspace.id)}
                          className="oa-btn oa-btn-primary"
                          style={{ padding: "0.35rem 0.75rem", fontSize: "0.72rem" }}
                          onClick={() => rememberWorkspace(organization.id, workspace.id)}
                        >
                          Open workspace
                        </Link>
                      </div>
                      <p className="detail">Preference: {workspace.industry?.selectionType === "CUSTOM_INDUSTRY" ? workspace.industry.customIndustryName : "General Business"}</p>
                      {organization.role !== "MEMBER" ? <IndustryEditor organizationId={organization.id} workspace={workspace} onSaved={load} /> : null}
                      <BrandManager organizationId={organization.id} workspaceId={workspace.id} canManage={organization.role !== "MEMBER"} />
                    </article>
                  ))}
                </div>
                {organization.role !== "MEMBER" ? (
                  <form style={{ marginTop: "1rem", display: "flex", flexWrap: "wrap", gap: "0.55rem" }} onSubmit={(event) => createWorkspace(event, organization.id)}>
                    <input
                      aria-label={`New workspace in ${organization.name}`}
                      required
                      minLength={2}
                      maxLength={80}
                      value={newWorkspaceNames[organization.id] ?? ""}
                      onChange={(event) => setNewWorkspaceNames((current) => ({ ...current, [organization.id]: event.target.value }))}
                      placeholder="New workspace name"
                      className="oa-field"
                      style={{ flex: 1, minWidth: "12rem", marginTop: 0 }}
                    />
                    <button type="submit" disabled={busy} className="oa-btn">Add workspace</button>
                  </form>
                ) : null}
              </section>
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
