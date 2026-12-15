"use client";

import { useEffect, useState, type FormEvent } from "react";

type Brand = { id: string; name: string; description: string; audience: string; voice: string };
type BrandValues = Omit<Brand, "id">;

export function BrandManager({
  organizationId,
  workspaceId,
  canManage,
}: {
  organizationId: string;
  workspaceId: string;
  canManage: boolean;
}) {
  const endpoint = `/api/organizations/${encodeURIComponent(organizationId)}/workspaces/${encodeURIComponent(workspaceId)}/brands`;
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [values, setValues] = useState<BrandValues>({ name: "", description: "", audience: "", voice: "" });

  useEffect(() => {
    let active = true;
    void fetch(endpoint, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Brand profiles could not be loaded.");
        if (active) setBrands(result.brands);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Brand profiles could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint]);

  function edit(brand: Brand) {
    setEditingId(brand.id);
    setValues({ name: brand.name, description: brand.description, audience: brand.audience, voice: brand.voice });
    setNotice("");
  }

  function resetForm() {
    setEditingId(null);
    setValues({ name: "", description: "", audience: "", voice: "" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(editingId ? `${endpoint}/${encodeURIComponent(editingId)}` : endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The brand profile could not be saved.");
      if (editingId) setBrands((current) => current.map((brand) => brand.id === editingId ? result.brand : brand));
      else setBrands((current) => [...current, result.brand]);
      resetForm();
      setNotice("Brand profile saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The brand profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(brand: Brand) {
    if (!window.confirm(`Delete the ${brand.name} brand profile?`)) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(brand.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The brand profile could not be deleted.");
      setBrands((current) => current.filter((item) => item.id !== brand.id));
      if (editingId === brand.id) resetForm();
      setNotice("Brand profile deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The brand profile could not be deleted.");
    }
  }

  return (
    <section className="oa-studio-panel" style={{ marginTop: "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>Brand kit</h4>
          <p style={{ margin: "0.25rem 0 0", color: "var(--oa-muted)", fontSize: "0.8rem" }}>Reusable voice and audience for Video · Image · Script</p>
        </div>
        <span style={{ fontSize: "0.7rem", color: "var(--oa-faint)" }}>{brands.length} saved</span>
      </div>

      {error ? <p className="oa-alert oa-alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="oa-alert oa-alert-ok" role="status">{notice}</p> : null}

      {loading ? (
        <div className="oa-card" role="status">Loading brand profiles…</div>
      ) : brands.length === 0 ? (
        <div className="oa-empty" style={{ minHeight: "8rem", padding: "1.25rem" }}>
          <div>
            <strong>No brand profiles yet</strong>
            <p>Add a kit so Create can apply voice and audience consistently.</p>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "0.55rem" }}>
          {brands.map((brand) => (
            <article key={brand.id} className="oa-card" style={{ padding: "0.85rem 1rem" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "0.95rem" }}>{brand.name}</h3>
                  {brand.description ? <p style={{ marginTop: "0.35rem" }}>{brand.description}</p> : null}
                  <p style={{ marginTop: "0.35rem", fontSize: "0.72rem", color: "var(--oa-faint)" }}>
                    Audience: {brand.audience || "Not specified"} · Voice: {brand.voice || "Not specified"}
                  </p>
                </div>
                {canManage ? (
                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button type="button" className="oa-btn" onClick={() => edit(brand)}>Edit</button>
                    <button type="button" className="oa-btn oa-btn-ghost" style={{ color: "var(--oa-danger)" }} onClick={() => void remove(brand)}>Delete</button>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {canManage ? (
        <form onSubmit={save} className="oa-card" style={{ marginTop: "0.85rem", display: "grid", gap: "0.65rem" }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: "0.9rem" }}>{editingId ? "Edit brand profile" : "Add a brand profile"}</p>
          <label className="oa-field" style={{ marginTop: 0 }}>
            Brand name
            <input required maxLength={100} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} placeholder="Business or brand name" />
          </label>
          <label className="oa-field">
            Description
            <textarea maxLength={500} rows={2} value={values.description} onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))} placeholder="What does this business offer? (optional)" />
          </label>
          <label className="oa-field">
            Audience
            <input maxLength={240} value={values.audience} onChange={(event) => setValues((current) => ({ ...current, audience: event.target.value }))} placeholder="Who is the audience? (optional)" />
          </label>
          <label className="oa-field">
            Voice
            <input maxLength={240} value={values.voice} onChange={(event) => setValues((current) => ({ ...current, voice: event.target.value }))} placeholder="How should the brand sound? (optional)" />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
            <button disabled={saving} className="oa-btn oa-btn-primary">{saving ? "Saving…" : editingId ? "Save changes" : "Save brand"}</button>
            {editingId ? <button type="button" onClick={resetForm} className="oa-btn oa-btn-ghost">Cancel</button> : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
