"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ContentDraftInput } from "@/features/content-drafts/service";

type ContentDraft = ContentDraftInput & { id: string; status: string; createdAt: string; updatedAt: string; generationProviderId?: string | null };
type WorkspaceProject = { id: string; name: string };
type WorkspaceBrand = { id: string; name: string };
type ProviderStatus = { configured: boolean; providerId: string | null; label: string | null; mode: "local" | "development-demo" | null; message: string };
type GenerationValues = { brief: string; title: string; contentType: string; language: string; tone: string; platform: string; projectId: string; brandId: string };

const emptyDraft: ContentDraftInput = { title: "", contentType: "Social post", body: "", language: "English", projectId: null, brandId: null };
const emptyGeneration: GenerationValues = { brief: "", title: "", contentType: "Social post", language: "English", tone: "Clear and helpful", platform: "", projectId: "", brandId: "" };

async function readJson(response: Response) {
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "The request could not be completed.";
    throw new Error(message);
  }
  return result as Record<string, unknown>;
}

export default function ContentDraftStudio({ organizationId, workspaceId }: { organizationId: string; workspaceId: string }) {
  const base = `/api/organizations/${encodeURIComponent(organizationId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  const endpoint = `${base}/content-drafts`;
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [brands, setBrands] = useState<WorkspaceBrand[]>([]);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [values, setValues] = useState<ContentDraftInput>(emptyDraft);
  const [generation, setGeneration] = useState<GenerationValues>(emptyGeneration);

  const providerBadge = useMemo(() => {
    if (!provider) return "Checking text provider…";
    if (!provider.configured) return "Manual drafting · generation gated";
    return provider.mode === "development-demo" ? "Development demo · not AI" : `${provider.label} · local generation`;
  }, [provider]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch(endpoint, { cache: "no-store" }).then(readJson),
      fetch(`${base}/projects`, { cache: "no-store" }).then(readJson),
      fetch(`${base}/brands`, { cache: "no-store" }).then(readJson),
      fetch(`${base}/ai-text/status`, { cache: "no-store" }).then(readJson),
    ]).then(([draftResult, projectResult, brandResult, providerResult]) => {
      if (!active) return;
      setDrafts(draftResult.drafts as ContentDraft[]);
      setProjects((projectResult.projects as WorkspaceProject[] | undefined) ?? []);
      setBrands((brandResult.brands as WorkspaceBrand[] | undefined) ?? []);
      setProvider(providerResult.provider as ProviderStatus);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Workspace content could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, endpoint]);

  function startEditing(draft: ContentDraft) {
    setEditingId(draft.id);
    setValues({ title: draft.title, contentType: draft.contentType, body: draft.body, language: draft.language, projectId: draft.projectId ?? null, brandId: draft.brandId ?? null });
    setNotice("");
  }

  function resetForm() { setEditingId(null); setValues(emptyDraft); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(editingId ? `${endpoint}/${encodeURIComponent(editingId)}` : endpoint, {
        method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      }));
      const savedDraft = result.draft as ContentDraft;
      if (editingId) setDrafts((current) => current.map((draft) => draft.id === editingId ? savedDraft : draft));
      else setDrafts((current) => [savedDraft, ...current]);
      resetForm(); setNotice(editingId ? "Draft changes saved." : "Draft saved to this workspace.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The draft could not be saved."); }
    finally { setSaving(false); }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setGenerating(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${endpoint}/generate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...generation, projectId: generation.projectId || null, brandId: generation.brandId || null }),
      }));
      const savedDraft = result.draft as ContentDraft;
      const usedProvider = result.provider as { label: string; mode: string };
      setDrafts((current) => [savedDraft, ...current]);
      setGeneration(emptyGeneration);
      setNotice(usedProvider.mode === "development-demo"
        ? "A clearly labeled development sample was saved. It is not AI-generated."
        : `Draft generated using ${usedProvider.label} and saved. Review it before use.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Draft generation failed."); }
    finally { setGenerating(false); }
  }

  async function remove(draft: ContentDraft) {
    if (!window.confirm(`Delete the “${draft.title}” draft?`)) return;
    setError(""); setNotice("");
    try {
      await readJson(await fetch(`${endpoint}/${encodeURIComponent(draft.id)}`, { method: "DELETE" }));
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
      if (editingId === draft.id) resetForm();
      setNotice("Draft deleted.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The draft could not be deleted."); }
  }

  return (
    <div className="oa-studio-panel">
      <div className="oa-banner">
        <p className="eyebrow">Script · Content</p>
        <h1>Content drafts</h1>
        <p className="lead">Write or generate posts, articles, and scripts. Drafts save to this workspace and can feed Video Script-to-Video.</p>
        <span className="oa-btn oa-btn-ghost" style={{ marginTop: "0.85rem", pointerEvents: "none" }}>{providerBadge}</span>
      </div>
      {provider ? <p className="oa-alert oa-alert-info">{provider.message}</p> : null}
      {error ? <p className="oa-alert oa-alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="oa-alert oa-alert-ok" role="status">{notice}</p> : null}

      <div className="oa-studio-layout">
        <div style={{ display: "grid", gap: "1rem" }}>
          <section className="oa-card">
            <h2 style={{ margin: 0 }}>Generate a first draft</h2>
            <p>Available only when a local text provider is configured. Output is an editable draft — not auto-published.</p>
            <form onSubmit={generate} style={{ marginTop: "0.85rem", display: "grid", gap: "0.75rem" }}>
              <label className="oa-field">
                What should the content say?
                <textarea required maxLength={3000} rows={4} value={generation.brief} onChange={(event) => setGeneration((current) => ({ ...current, brief: event.target.value }))} placeholder="Goal + facts only. Missing facts will not be invented." />
              </label>
              <div style={{ display: "grid", gap: "0.65rem", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))" }}>
                <label className="oa-field">Draft title<input maxLength={120} value={generation.title} onChange={(event) => setGeneration((current) => ({ ...current, title: event.target.value }))} /></label>
                <label className="oa-field">Format<input required maxLength={80} value={generation.contentType} onChange={(event) => setGeneration((current) => ({ ...current, contentType: event.target.value }))} /></label>
                <label className="oa-field">Language<input required maxLength={80} value={generation.language} onChange={(event) => setGeneration((current) => ({ ...current, language: event.target.value }))} /></label>
                <label className="oa-field">Tone<input required maxLength={100} value={generation.tone} onChange={(event) => setGeneration((current) => ({ ...current, tone: event.target.value }))} /></label>
                <label className="oa-field">Platform<input maxLength={80} value={generation.platform} onChange={(event) => setGeneration((current) => ({ ...current, platform: event.target.value }))} /></label>
                <label className="oa-field">Project<select value={generation.projectId} onChange={(event) => setGeneration((current) => ({ ...current, projectId: event.target.value }))}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
                <label className="oa-field" style={{ gridColumn: "1 / -1" }}>Brand<select value={generation.brandId} onChange={(event) => setGeneration((current) => ({ ...current, brandId: event.target.value }))}><option value="">No brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
              </div>
              <button type="submit" disabled={!provider?.configured || generating || loading} className="oa-btn oa-btn-primary">
                {generating ? "Generating…" : "Generate draft"}
              </button>
            </form>
          </section>

          <section className="oa-card">
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
              <div>
                <h2 style={{ margin: 0 }}>{editingId ? "Edit draft" : "Write manually"}</h2>
                <p>Works even when generation is gated.</p>
              </div>
              {editingId ? <button type="button" className="oa-btn oa-btn-ghost" onClick={resetForm}>Cancel</button> : null}
            </div>
            <form onSubmit={save} style={{ marginTop: "0.85rem", display: "grid", gap: "0.75rem" }}>
              <div style={{ display: "grid", gap: "0.65rem", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))" }}>
                <label className="oa-field">Title<input required maxLength={120} value={values.title} onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))} /></label>
                <label className="oa-field">Format<input required maxLength={80} value={values.contentType} onChange={(event) => setValues((current) => ({ ...current, contentType: event.target.value }))} /></label>
                <label className="oa-field">Language<input required maxLength={80} value={values.language} onChange={(event) => setValues((current) => ({ ...current, language: event.target.value }))} /></label>
                <label className="oa-field">Project<select value={values.projectId ?? ""} onChange={(event) => setValues((current) => ({ ...current, projectId: event.target.value || null }))}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
                <label className="oa-field" style={{ gridColumn: "1 / -1" }}>Brand<select value={values.brandId ?? ""} onChange={(event) => setValues((current) => ({ ...current, brandId: event.target.value || null }))}><option value="">No brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
              </div>
              <label className="oa-field">
                Draft content
                <textarea maxLength={15000} rows={8} value={values.body} onChange={(event) => setValues((current) => ({ ...current, body: event.target.value }))} />
              </label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="submit" disabled={saving} className="oa-btn oa-btn-primary">{saving ? "Saving…" : editingId ? "Save changes" : "Save draft"}</button>
                {!editingId ? <button type="button" className="oa-btn" onClick={() => setValues(emptyDraft)}>Clear</button> : null}
              </div>
            </form>
          </section>
        </div>

        <section>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.65rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Saved drafts</h2>
            <span style={{ color: "var(--oa-faint)", fontSize: "0.75rem" }}>{drafts.length} total</span>
          </div>
          {loading ? (
            <div className="oa-card" role="status">Loading…</div>
          ) : drafts.length === 0 ? (
            <div className="oa-empty"><div><strong>Empty, for now</strong><p>Write or generate a draft to fill this library.</p></div></div>
          ) : (
            <div style={{ display: "grid", gap: "0.65rem" }}>
              {drafts.map((draft) => (
                <article key={draft.id} className="oa-card">
                  <p style={{ margin: 0, fontSize: "0.68rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--oa-accent)" }}>{draft.contentType} · {draft.language}</p>
                  <h3 style={{ margin: "0.35rem 0 0" }}>{draft.title}</h3>
                  {draft.body ? <p style={{ marginTop: "0.45rem", whiteSpace: "pre-wrap" }}>{draft.body.slice(0, 280)}{draft.body.length > 280 ? "…" : ""}</p> : <p style={{ marginTop: "0.45rem", fontStyle: "italic", color: "var(--oa-faint)" }}>No content yet.</p>}
                  <div style={{ display: "flex", gap: "0.65rem", marginTop: "0.65rem" }}>
                    <button type="button" className="oa-btn" onClick={() => startEditing(draft)}>Edit</button>
                    <button type="button" className="oa-btn oa-btn-ghost" style={{ color: "var(--oa-danger)" }} onClick={() => void remove(draft)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
