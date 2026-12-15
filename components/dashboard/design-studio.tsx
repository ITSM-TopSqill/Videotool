"use client";
/* eslint @next/next/no-img-element: off -- Workspace images use cookie-authorized asset routes. */

import { useEffect, useState, type FormEvent } from "react";
import { designTemplates } from "@/features/design-studio/templates";
import { duplicateDesignPage, moveDesignPage } from "@/features/design-studio/page-order";

type DesignPage = { heading: string; body: string; highlight: string; imageAssetIds: string[] };
type DesignDocument = { id: string; title: string; format: string; theme: string; pages: DesignPage[]; brandId: string | null; sourceAssetIds?: string[]; updatedAt: string };
type Editor = { title: string; format: string; theme: string; pages: DesignPage[]; brandId: string | null; sourceAssetIds: string[] };
type WorkspaceBrand = { id: string; name: string; description: string; audience: string; voice: string };
type WorkspaceAsset = { id: string; originalName: string; mimeType: string; sizeBytes: number };
type WorkspaceTemplate = { id: string; name: string; kind: "CREATIVE" | "DOCUMENT"; format: string; content: Record<string, unknown>; assetIds: string[] };
const blankEditor: Editor = { title: "", format: "Brochure", theme: "editorial", pages: [{ heading: "Cover", body: "Add your introduction and the main message for this document.", highlight: "Key message", imageAssetIds: [] }], brandId: null, sourceAssetIds: [] };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character] ?? character);
}

async function json(response: Response) {
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "The design request could not be completed.";
    throw new Error(message);
  }
  return result as Record<string, unknown>;
}

export default function DesignStudio({ organizationId, workspaceId }: { organizationId: string; workspaceId: string }) {
  const base = `/api/organizations/${encodeURIComponent(organizationId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  const endpoint = `${base}/design-documents`;
  const [documents, setDocuments] = useState<DesignDocument[]>([]);
  const [brands, setBrands] = useState<WorkspaceBrand[]>([]);
  const [assets, setAssets] = useState<WorkspaceAsset[]>([]);
  const [workspaceTemplates, setWorkspaceTemplates] = useState<WorkspaceTemplate[]>([]);
  const [editor, setEditor] = useState<Editor>(blankEditor);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateCategory, setTemplateCategory] = useState("All categories");
  const [templateName, setTemplateName] = useState("");
  const [importing, setImporting] = useState(false);
  const [uploadingSource, setUploadingSource] = useState(false);
  const [importAssetId, setImportAssetId] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch(endpoint, { cache: "no-store" }).then(json),
      fetch(`${base}/brands`, { cache: "no-store" }).then(json),
      fetch(`${base}/assets`, { cache: "no-store" }).then(json),
      fetch(`${base}/templates`, { cache: "no-store" }).then(json),
    ]).then(([result, brandResult, assetResult, templateResult]) => {
      if (active) {
        setDocuments(result.documents as DesignDocument[]);
        setBrands((brandResult.brands as WorkspaceBrand[] | undefined) ?? []);
        setAssets((assetResult.assets as WorkspaceAsset[] | undefined) ?? []);
        setWorkspaceTemplates((templateResult.templates as WorkspaceTemplate[] | undefined) ?? []);
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Saved designs could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, endpoint]);

  function startNew(format = "Brochure") {
    setEditingId(null);
    setEditor({ ...blankEditor, format, title: format === "Social carousel" ? "Social carousel" : format === "Presentation" ? "Business presentation" : "Business brochure" });
    setError(""); setNotice("");
  }

  function edit(document: DesignDocument) {
    setEditingId(document.id);
    setEditor({ title: document.title, format: document.format, theme: document.theme, pages: document.pages.map((page) => ({ ...page, imageAssetIds: page.imageAssetIds ?? [] })), brandId: document.brandId ?? null, sourceAssetIds: document.sourceAssetIds ?? [] });
    setError(""); setNotice("");
  }

  function movePage(index: number, direction: -1 | 1) {
    setEditor((current) => ({ ...current, pages: moveDesignPage(current.pages, index, direction) }));
  }

  function duplicatePage(index: number) {
    if (editor.pages.length >= 12) return;
    setEditor((current) => ({ ...current, pages: duplicateDesignPage(current.pages, index) }));
    setNotice("Page duplicated with its editable text and shared image references."); setError("");
  }

  function applyTemplate(template: typeof designTemplates[number]) {
    setEditingId(null);
    setEditor({ title: template.name, format: template.format, theme: template.theme, pages: template.pages.map((page) => ({ ...page, imageAssetIds: [] })), brandId: null, sourceAssetIds: [] });
    setNotice("Template copied into the editor. Replace instructional text with approved content before sharing.");
    setError("");
  }

  function applyWorkspaceTemplate(template: WorkspaceTemplate) {
    const available = new Set(assets.filter((asset) => asset.mimeType.startsWith("image/")).map((asset) => asset.id));
    if (template.kind === "DOCUMENT") {
      const source = template.content as unknown as Editor;
      const pages = Array.isArray(source.pages) ? source.pages.map((page) => ({ ...page, imageAssetIds: page.imageAssetIds.filter((id) => available.has(id)) })) : [];
      if (!pages.length) { setError("This workspace template does not contain document pages."); return; }
      setEditingId(null); setEditor({ title: `${template.name} copy`, format: source.format, theme: source.theme, pages, brandId: brands.some((brand) => brand.id === source.brandId) ? source.brandId : null, sourceAssetIds: [] });
      setNotice("A new editable design was created from the workspace template."); setError(""); return;
    }
    const source = template.content as unknown as { title?: string; aspectRatio?: string; brief?: { industry?: string }; designState?: { headline?: string; subtitle?: string; body?: string; cta?: string }; sourceAssetIds?: string[] };
    const imageAssetIds = (source.sourceAssetIds ?? template.assetIds).filter((id) => available.has(id)).slice(0, 4);
    setEditingId(null); setEditor({ title: `${template.name} brochure`, format: "Brochure", theme: "modern", brandId: null, sourceAssetIds: [], pages: [{ heading: source.designState?.headline ?? template.name, body: [source.designState?.body, source.brief?.industry ? `Industry: ${source.brief.industry}` : ""].filter(Boolean).join("\n\n"), highlight: source.designState?.subtitle || source.designState?.cta || "", imageAssetIds }] });
    setNotice("Creative template content converted into a new editable document page."); setError("");
  }

  async function saveWorkspaceTemplate() {
    const name = templateName.trim(); if (!name) { setError("Enter a name for the reusable template."); return; }
    setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/templates`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, kind: "DOCUMENT", content: { ...editor, title: editor.title.trim() || name } }) });
      const result = await json(response); const template = result.template as WorkspaceTemplate;
      setWorkspaceTemplates((current) => [template, ...current]); setTemplateName(""); setNotice("Editable document template saved to this workspace and available in Creative Studio.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace template could not be saved."); }
  }

  async function deleteWorkspaceTemplate(template: WorkspaceTemplate) {
    try {
      await json(await fetch(`${base}/templates/${encodeURIComponent(template.id)}`, { method: "DELETE" }));
      setWorkspaceTemplates((current) => current.filter((item) => item.id !== template.id)); setNotice("Workspace template removed."); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace template could not be removed."); }
  }

  function assetUrl(assetId: string) { return `${base}/assets/${encodeURIComponent(assetId)}/content`; }

  async function importDocx(assetId: string) {
    if (!assetId) return;
    setImporting(true); setError(""); setNotice("");
    try {
      const result = await json(await fetch(`${endpoint}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId }) }));
      const document = result.document as DesignDocument;
      setDocuments((current) => [document, ...current.filter((item) => item.id !== document.id)]);
      setEditingId(document.id); setEditor({ title: document.title, format: document.format, theme: document.theme, pages: document.pages, brandId: document.brandId ?? null, sourceAssetIds: document.sourceAssetIds ?? [] });
      setNotice("DOCX text was imported into editable brochure pages and the source file is linked in this workspace. Text was not AI rewritten.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "DOCX could not be imported."); }
    finally { setImporting(false); }
  }

  async function uploadAndImportDocx(file?: File) {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setError("DOCX brochure import is limited to 20 MB."); return; }
    setUploadingSource(true); setError(""); setNotice("");
    try {
      const form = new FormData(); form.set("file", file);
      const result = await json(await fetch(`${base}/assets`, { method: "POST", body: form }));
      const asset = result.asset as WorkspaceAsset;
      setAssets((current) => [asset, ...current.filter((item) => item.id !== asset.id)]);
      setImportAssetId(asset.id);
      await importDocx(asset.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "DOCX upload or import failed."); }
    finally { setUploadingSource(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const result = await json(await fetch(editingId ? `${endpoint}/${encodeURIComponent(editingId)}` : endpoint, {
        method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editor),
      }));
      const saved = result.document as DesignDocument;
      setDocuments((current) => editingId ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
      setEditingId(saved.id); setEditor({ title: saved.title, format: saved.format, theme: saved.theme, pages: saved.pages, brandId: saved.brandId ?? null, sourceAssetIds: saved.sourceAssetIds ?? [] });
      setNotice("Design saved to this workspace.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The design could not be saved."); }
    finally { setSaving(false); }
  }

  async function exportHtml() {
    setError(""); setNotice("");
    try {
      const assetIds = [...new Set(editor.pages.flatMap((page) => page.imageAssetIds))];
      const totalBytes = assetIds.reduce((sum, id) => sum + (assets.find((asset) => asset.id === id)?.sizeBytes ?? 0), 0);
      if (totalBytes > 20 * 1024 * 1024) throw new Error("Portable HTML export is limited to 20 MB of selected images.");
      const dataUrls = new Map<string, string>();
      await Promise.all(assetIds.map(async (id) => {
        const response = await fetch(assetUrl(id), { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) throw new Error("A selected workspace image could not be loaded for export.");
        const imageBlob = await response.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("An image could not be embedded in the HTML export.")); reader.onerror = () => reject(new Error("An image could not be embedded in the HTML export.")); reader.readAsDataURL(imageBlob); });
        dataUrls.set(id, dataUrl);
      }));
      const brand = brands.find((item) => item.id === editor.brandId);
      const pages = editor.pages.map((page, index) => `<article class="page"><p class="eyebrow">${escapeHtml(editor.format)} · ${index + 1} / ${editor.pages.length}</p>${brand ? `<p class="brand">${escapeHtml(brand.name)}</p>` : ""}<h1>${escapeHtml(page.heading)}</h1>${page.imageAssetIds.map((id) => `<img class="page-image" alt="Workspace image" src="${dataUrls.get(id) ?? ""}">`).join("")}<p class="body">${escapeHtml(page.body).replace(/\n/g, "<br>")}</p>${page.highlight ? `<blockquote>${escapeHtml(page.highlight)}</blockquote>` : ""}</article>`).join("\n");
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(editor.title)}</title><style>body{margin:0;background:#f1f1f1;color:#182235;font-family:Arial,sans-serif}.page{box-sizing:border-box;width:800px;min-height:1050px;margin:32px auto;padding:88px 76px;background:white;border-top:12px solid #5146e5;page-break-after:always}.eyebrow{text-transform:uppercase;letter-spacing:.15em;color:#5146e5;font-size:12px;font-weight:bold}h1{font-size:48px;line-height:1.08;margin:80px 0 32px}.page-image{display:block;max-width:100%;max-height:430px;object-fit:contain;margin:28px auto}.body{white-space:normal;font-size:20px;line-height:1.7;color:#4b5563}blockquote{margin:54px 0;padding:22px 28px;border-left:5px solid #5146e5;background:#f5f4ff;font-size:24px;font-weight:bold}@media print{body{background:white}.page{margin:0;width:100%;min-height:100vh;box-shadow:none}}</style></head><body>${pages}</body></html>`;
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${editor.title.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "design"}.html`; anchor.click(); URL.revokeObjectURL(url);
      setNotice("Portable HTML downloaded with selected workspace images embedded. DOCX/PPTX/PDF export is not provided by this download.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The HTML export could not be created."); }
  }

  async function exportOffice(format: "pdf" | "docx" | "pptx") {
    if (!editingId) { setError("Save this document before exporting it."); return; }
    setExporting(format); setError(""); setNotice("");
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(editingId)}/export`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format }),
      });
      if (!response.ok) await json(response);
      const blob = await response.blob();
      if (blob.size < 100) throw new Error("The exported file is incomplete.");
      const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `${editor.title.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "design"}.${format}`;
      anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${format.toUpperCase()} exported. Text and images are saved as document elements that can be edited in a compatible application.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : `${format.toUpperCase()} export failed.`); }
    finally { setExporting(null); }
  }

  async function duplicate(document: DesignDocument) {
    try {
      const result = await json(await fetch(`${endpoint}/${encodeURIComponent(document.id)}/duplicate`, { method: "POST" }));
      const copy = result.document as DesignDocument;
      setDocuments((current) => [copy, ...current]);
      setNotice("A separate copy was created in this workspace."); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The design could not be duplicated."); }
  }

  async function remove(document: DesignDocument) {
    if (!window.confirm(`Delete “${document.title}”?`)) return;
    try {
      await json(await fetch(`${endpoint}/${encodeURIComponent(document.id)}`, { method: "DELETE" }));
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      if (editingId === document.id) startNew();
      setNotice("Design deleted."); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The design could not be deleted."); }
  }

  const inputClass = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-indigo-500";
  const imageAssets = assets.filter((asset) => asset.mimeType.startsWith("image/"));
  const docxAssets = assets.filter((asset) => asset.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  const categories = ["All categories", ...new Set(designTemplates.map((template) => template.category))];
  const filteredTemplates = designTemplates.filter((template) => (templateCategory === "All categories" || template.category === templateCategory)
    && `${template.name} ${template.description} ${template.tags.join(" ")}`.toLowerCase().includes(templateSearch.trim().toLowerCase()));
  return <div className="oa-studio-panel mx-auto max-w-7xl">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Design and Template Studio</p><h1 className="mt-2 text-3xl font-bold">Editable business creatives</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Create multi-page brochures, social carousels, and presentations from editable templates. Documents save to this workspace. This first design slice uses local templates; it does not generate AI images.</p></div><span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900">Editable templates · no paid provider</span></header>
    {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}{notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-lg font-bold">Template library</h2><p className="mt-1 text-sm text-slate-500">Search and preview layouts, then customize and save one to your workspace.</p></div><div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2"><label className="text-xs font-semibold">Search templates<input value={templateSearch} onChange={(event) => setTemplateSearch(event.target.value)} placeholder="Company, flyer, pitch…" className={inputClass} /></label><label className="text-xs font-semibold">Category<select value={templateCategory} onChange={(event) => setTemplateCategory(event.target.value)} className={inputClass}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{filteredTemplates.map((template) => <article key={template.id} className="rounded-xl border border-slate-200 p-4"><p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600">{template.category} · {template.pages.length} pages</p><h3 className="mt-1 font-bold">{template.name}</h3><p className="mt-2 min-h-10 text-xs leading-5 text-slate-500">{template.description}</p><div className="mt-3 rounded-lg bg-slate-50 p-3"><p className="text-[10px] font-semibold uppercase text-slate-400">Preview · page 1</p><p className="mt-2 text-sm font-bold">{template.pages[0]?.heading}</p><p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-500">{template.pages[0]?.body}</p></div><button type="button" onClick={() => applyTemplate(template)} className="mt-3 w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">Customize template</button></article>)}{filteredTemplates.length === 0 && <p className="text-sm text-slate-500">No templates match this search.</p>}</div></section>
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-end gap-3"><label className="min-w-48 flex-1 text-xs font-semibold">Save current design as a reusable template<input value={templateName} onChange={(event) => setTemplateName(event.target.value)} maxLength={100} placeholder="e.g. Company profile" className={inputClass} /></label><button type="button" onClick={() => void saveWorkspaceTemplate()} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">Save template</button></div>{workspaceTemplates.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{workspaceTemplates.map((template) => <div key={template.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 pl-3 pr-2 py-1.5"><button type="button" onClick={() => applyWorkspaceTemplate(template)} className="text-xs font-medium">{template.name} · {template.kind === "CREATIVE" ? "Creative" : "Document"}</button><button type="button" onClick={() => void deleteWorkspaceTemplate(template)} aria-label={`Delete ${template.name}`} className="rounded-full px-1 text-xs text-rose-700">×</button></div>)}</div>}<p className="mt-2 text-xs text-slate-500">These workspace templates retain image usage references and are reusable in Creative Studio.</p></section>
    <div className="mb-5 flex flex-wrap gap-2">{["Brochure", "Social carousel", "Presentation"].map((format) => <button key={format} type="button" onClick={() => startNew(format)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:border-indigo-400 hover:text-indigo-700">+ Blank {format}</button>)}{(["pdf", "docx", "pptx"] as const).map((format) => <button key={format} type="button" disabled={!editingId || exporting !== null} onClick={() => void exportOffice(format)} title={!editingId ? "Save this document before exporting" : undefined} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold uppercase text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50">{exporting === format ? "Exporting…" : `Export ${format.toUpperCase()}`}</button>)}<button type="button" onClick={() => void exportHtml()} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:border-indigo-400">Portable HTML</button></div>
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(20rem,0.75fr)_minmax(0,1.25fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-bold">Document editor</h2><form onSubmit={save} className="space-y-4"><label className="block text-sm font-semibold">Document name<input required maxLength={120} value={editor.title} onChange={(event) => setEditor((current) => ({ ...current, title: event.target.value }))} className={inputClass} /></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Format<select value={editor.format} onChange={(event) => setEditor((current) => ({ ...current, format: event.target.value }))} className={inputClass}>{["Brochure", "Social carousel", "Presentation"].map((format) => <option key={format}>{format}</option>)}</select></label><label className="block text-sm font-semibold">Template style<select value={editor.theme} onChange={(event) => setEditor((current) => ({ ...current, theme: event.target.value }))} className={inputClass}><option value="editorial">Editorial</option><option value="modern">Modern</option><option value="warm">Warm</option></select></label><label className="block text-sm font-semibold sm:col-span-2">Brand profile<select value={editor.brandId ?? ""} onChange={(event) => setEditor((current) => ({ ...current, brandId: event.target.value || null }))} className={inputClass}><option value="">No brand profile</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select><span className="mt-1 block text-xs font-normal text-slate-500">Only brand profiles from this workspace can be selected.</span></label></div>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4"><h3 className="text-sm font-bold">Import source document</h3><p className="mt-1 text-xs leading-5 text-slate-600">Upload a DOCX or select one already in this workspace. It is split into editable brochure pages; text is preserved, not AI rewritten or fact-checked. PDF and PPTX text import are not available.</p><div className="mt-3 flex flex-wrap items-end gap-3"><label className="cursor-pointer rounded-xl border border-indigo-300 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-800">{uploadingSource ? "Uploading…" : "Upload DOCX and import"}<input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={uploadingSource || importing} onChange={(event) => { void uploadAndImportDocx(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} className="sr-only" /></label><label className="min-w-48 flex-1 text-xs font-semibold">Workspace DOCX<select value={importAssetId} onChange={(event) => setImportAssetId(event.target.value)} className={inputClass}><option value="">Choose an uploaded DOCX</option>{docxAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label><button type="button" disabled={!importAssetId || importing || uploadingSource} onClick={() => void importDocx(importAssetId)} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{importing ? "Importing…" : "Create brochure from DOCX"}</button></div>{editor.sourceAssetIds.length > 0 && <p className="mt-2 text-xs text-slate-600">Linked source: {docxAssets.filter((asset) => editor.sourceAssetIds.includes(asset.id)).map((asset) => asset.originalName).join(", ") || "workspace source document"}. Its usage reference prevents accidental deletion.</p>}</div>
        <div className="space-y-4">{editor.pages.map((page, index) => <fieldset key={index} className="rounded-xl border border-slate-200 p-4"><legend className="px-2 text-sm font-bold">Page {index + 1}</legend><label className="block text-xs font-semibold">Heading<input required maxLength={160} value={page.heading} onChange={(event) => setEditor((current) => ({ ...current, pages: current.pages.map((item, i) => i === index ? { ...item, heading: event.target.value } : item) }))} className={inputClass} /></label><label className="mt-3 block text-xs font-semibold">Body<textarea rows={5} maxLength={5000} value={page.body} onChange={(event) => setEditor((current) => ({ ...current, pages: current.pages.map((item, i) => i === index ? { ...item, body: event.target.value } : item) }))} className={`${inputClass} resize-y`} /></label><label className="mt-3 block text-xs font-semibold">Highlight<input maxLength={300} value={page.highlight} onChange={(event) => setEditor((current) => ({ ...current, pages: current.pages.map((item, i) => i === index ? { ...item, highlight: event.target.value } : item) }))} className={inputClass} /></label><fieldset className="mt-4"><legend className="text-xs font-semibold">Shared workspace images <span className="font-normal text-slate-500">(up to 4 per page)</span></legend>{imageAssets.length === 0 ? <p className="mt-2 text-xs text-slate-500">Upload or create an image in Creative Studio to reuse it here.</p> : <div className="mt-2 grid grid-cols-2 gap-2">{imageAssets.map((asset) => { const selected = page.imageAssetIds.includes(asset.id); return <label key={asset.id} className={`flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs ${selected ? "border-indigo-400 bg-indigo-50" : "border-slate-200"}`}><input type="checkbox" checked={selected} disabled={!selected && page.imageAssetIds.length >= 4} onChange={(event) => setEditor((current) => ({ ...current, pages: current.pages.map((item, i) => i === index ? { ...item, imageAssetIds: event.target.checked ? [...item.imageAssetIds, asset.id] : item.imageAssetIds.filter((id) => id !== asset.id) } : item) }))} /><img src={assetUrl(asset.id)} alt="" className="h-10 w-10 rounded object-cover" /><span className="truncate">{asset.originalName}</span></label>; })}</div>}</fieldset><div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={index === 0} onClick={() => movePage(index, -1)} className="text-xs font-semibold text-indigo-700 disabled:opacity-40">Move up</button><button type="button" disabled={index === editor.pages.length - 1} onClick={() => movePage(index, 1)} className="text-xs font-semibold text-indigo-700 disabled:opacity-40">Move down</button><button type="button" disabled={editor.pages.length >= 12} onClick={() => duplicatePage(index)} className="text-xs font-semibold text-indigo-700 disabled:opacity-40">Duplicate page</button>{editor.pages.length > 1 && <button type="button" onClick={() => setEditor((current) => ({ ...current, pages: current.pages.filter((_, i) => i !== index) }))} className="text-xs font-semibold text-rose-700">Remove page</button>}</div></fieldset>)}</div>
        <div className="flex flex-wrap gap-3"><button type="button" disabled={editor.pages.length >= 12} onClick={() => setEditor((current) => ({ ...current, pages: [...current.pages, { heading: `Page ${current.pages.length + 1}`, body: "Add your content for this page.", highlight: "", imageAssetIds: [] }] }))} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Add page</button><button disabled={saving} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Save document"}</button></div>
      </form></section>
      <section><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Live document preview</h2><span className="text-xs text-slate-500">{editor.pages.length} page{editor.pages.length === 1 ? "" : "s"}</span></div><div className="space-y-5">{editor.pages.map((page, index) => <article key={index} className={`mx-auto min-h-[27rem] max-w-2xl border-t-8 bg-white p-8 shadow-lg md:min-h-[34rem] md:p-14 ${editor.theme === "modern" ? "border-slate-900" : editor.theme === "warm" ? "border-amber-600" : "border-indigo-600"}`}><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">{editor.format} · {index + 1} / {editor.pages.length}</p><h3 className="mt-10 break-words text-4xl font-bold leading-tight text-slate-900 md:text-5xl">{page.heading || "Untitled page"}</h3>{page.imageAssetIds.length > 0 && <div className="mt-6 grid grid-cols-2 gap-3">{page.imageAssetIds.map((id) => <img key={id} src={assetUrl(id)} alt="Workspace image used on this page" className="max-h-64 w-full rounded-lg object-cover" />)}</div>}<p className="mt-8 whitespace-pre-wrap break-words text-base leading-8 text-slate-600">{page.body || "Your page text will appear here."}</p>{page.highlight && <blockquote className="mt-10 border-l-4 border-indigo-400 bg-indigo-50 p-5 text-lg font-semibold text-slate-800">{page.highlight}</blockquote>}<p className="mt-16 text-xs text-slate-400">{editor.title} · Page {index + 1}</p></article>)}</div></section>
    </div>
    <section className="mt-10"><h2 className="mb-3 text-lg font-bold">Saved workspace designs</h2>{loading ? <p className="rounded-xl bg-white p-5 text-sm text-slate-500" role="status">Loading saved designs…</p> : documents.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">Your saved designs will appear here.</p> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{documents.map((document) => <article key={document.id} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase text-indigo-600">{document.format} · {document.pages.length} pages</p><h3 className="mt-1 font-bold">{document.title}</h3><div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold"><button type="button" onClick={() => edit(document)} className="text-indigo-700">Edit</button><button type="button" onClick={() => void duplicate(document)} className="text-indigo-700">Duplicate</button><button type="button" onClick={() => void remove(document)} className="text-rose-700">Delete</button></div></article>)}</div>}</section>
    <p className="mt-6 text-xs leading-5 text-slate-500">PDF is a fixed layout document. DOCX text and images are separate editable Word elements; PPTX headings, body text, accents and images are separate slide elements. Custom font uploads and advanced freeform layout controls are not enabled.</p>
  </div>;
}
