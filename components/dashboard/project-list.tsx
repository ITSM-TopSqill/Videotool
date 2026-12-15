import type { Project } from "@/features/projects/types";

type ProjectListProps = {
  projects: Project[];
  onCreate: () => void;
  onDelete: (id: Project["id"]) => void;
  loading?: boolean;
  deletingId?: Project["id"] | null;
  localProjectCount?: number;
  importingLocalProjects?: boolean;
  importStatus?: { kind: "success" | "error"; message: string } | null;
  onImportLocalProjects?: () => void;
};

export default function ProjectList({
  projects,
  onCreate,
  onDelete,
  loading = false,
  deletingId = null,
  localProjectCount = 0,
  importingLocalProjects = false,
  importStatus = null,
  onImportLocalProjects,
}: ProjectListProps) {
  return (
    <div>
      {onImportLocalProjects && localProjectCount > 0 ? (
        <section className="oa-card" style={{ marginBottom: "1rem", display: "flex", flexWrap: "wrap", gap: "0.85rem", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1rem" }}>Import projects saved in this browser</h2>
            <p>{localProjectCount} local project{localProjectCount === 1 ? "" : "s"} found. Import creates workspace copies and leaves browser copies untouched.</p>
          </div>
          <button type="button" disabled={importingLocalProjects} onClick={onImportLocalProjects} className="oa-btn oa-btn-primary">
            {importingLocalProjects ? "Importing…" : "Import local projects"}
          </button>
        </section>
      ) : null}
      {importStatus ? (
        <p className={`oa-alert ${importStatus.kind === "error" ? "oa-alert-error" : "oa-alert-ok"}`} role={importStatus.kind === "error" ? "alert" : "status"}>
          {importStatus.message}
        </p>
      ) : null}

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.75rem", alignItems: "center", marginBottom: "1rem" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.45rem", fontWeight: 800 }}>Director Projects</h1>
          <p style={{ margin: "0.35rem 0 0", color: "var(--oa-muted)", fontSize: "0.88rem" }}>Complete library of project briefs for your content workflow.</p>
        </div>
        <button type="button" onClick={onCreate} className="oa-btn oa-btn-primary">+ Create project</button>
      </div>

      {loading ? (
        <div className="oa-card" role="status">Loading projects…</div>
      ) : projects.length === 0 ? (
        <div className="oa-empty">
          <div>
            <strong>Empty, for now</strong>
            <p>Your first project brief changes that.</p>
            <button type="button" onClick={onCreate} className="oa-btn oa-btn-primary" style={{ marginTop: "1rem" }}>
              Create your first project
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))" }}>
          {projects.map((project) => (
            <article key={project.id} className="oa-card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <h3 style={{ margin: 0 }}>{project.name}</h3>
                <button
                  type="button"
                  disabled={deletingId === project.id}
                  onClick={() => onDelete(project.id)}
                  className="oa-btn oa-btn-ghost"
                  style={{ padding: "0.25rem 0.65rem", fontSize: "0.7rem", color: "var(--oa-danger)" }}
                >
                  {deletingId === project.id ? "…" : "Delete"}
                </button>
              </div>
              <p style={{ marginTop: "0.45rem" }}>{project.industry || "General"} · {project.brand || "Brand"} · {project.language || "EN"}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
