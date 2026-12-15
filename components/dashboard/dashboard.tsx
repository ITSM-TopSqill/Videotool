"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { saveProjects } from "@/features/projects/storage";
import { useProjects } from "@/features/projects/use-projects";
import type { Project } from "@/features/projects/types";
import { VIDEO_PRODUCT_FOCUS } from "@/lib/product-focus";
import ContentDraftStudio from "./content-draft-studio";
import DesignStudio from "./design-studio";
import VideoStudio from "./video-studio";
import CreativeStudio from "./creative-studio";
import Overview from "./overview";
import ProjectForm from "./project-form";
import ProjectList from "./project-list";
import Sidebar from "./sidebar";
import { PageNavActions } from "@/components/navigation/page-nav-actions";

type DashboardProps = { selectedWorkspace?: { organizationId: string; workspaceId: string } };

type AccountOrganization = {
  id: string;
  workspaces: Array<{ id: string }>;
};

function isInaccessibleWorkspaceError(message: string) {
  return /belong to this organization|Workspace not found/i.test(message);
}

export default function Dashboard({ selectedWorkspace }: DashboardProps) {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  const workspaceRecoveryKey = useRef<string | null>(null);
  const [active, setActive] = useState(VIDEO_PRODUCT_FOCUS ? "Video Studio" : "Overview");
  const [showForm, setShowForm] = useState(false);
  const localProjects = useProjects();
  const [workspaceProjects, setWorkspaceProjects] = useState<Project[]>([]);
  const [workspaceName, setWorkspaceName] = useState("");
  const [loadedProjectsEndpoint, setLoadedProjectsEndpoint] = useState<string | null>(null);
  const [projectsError, setProjectsError] = useState("");
  const [recoveringWorkspace, setRecoveringWorkspace] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState<Project["id"] | null>(null);
  const [importingLocalProjects, setImportingLocalProjects] = useState(false);
  const [importStatus, setImportStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const projects = selectedWorkspace ? workspaceProjects : localProjects;
  const projectsEndpoint = selectedWorkspace
    ? `/api/organizations/${encodeURIComponent(selectedWorkspace.organizationId)}/workspaces/${encodeURIComponent(selectedWorkspace.workspaceId)}/projects`
    : null;
  const projectsLoading = Boolean(projectsEndpoint) && loadedProjectsEndpoint !== projectsEndpoint;
  const needsSignIn = /sign in/i.test(projectsError);
  const inaccessibleWorkspace = Boolean(projectsError) && isInaccessibleWorkspaceError(projectsError);

  useEffect(() => {
    if (!projectsEndpoint) return;
    let activeRequest = true;
    void fetch(projectsEndpoint, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Projects could not be loaded.");
        if (activeRequest) {
          setProjectsError("");
          setWorkspaceProjects(result.projects);
          setWorkspaceName(result.workspace.name);
        }
      })
      .catch((cause: unknown) => {
        if (activeRequest) setProjectsError(cause instanceof Error ? cause.message : "Projects could not be loaded.");
      })
      .finally(() => {
        if (activeRequest) setLoadedProjectsEndpoint(projectsEndpoint);
      });
    return () => { activeRequest = false; };
  }, [projectsEndpoint]);

  /** Stale walkthrough/other-user org IDs in the URL look like a sign-in loop on Video — recover to a workspace this account owns. */
  useEffect(() => {
    if (!selectedWorkspace || sessionPending || !signedIn || projectsLoading) return;
    if (!inaccessibleWorkspace) {
      workspaceRecoveryKey.current = null;
      return;
    }

    const recoveryKey = `${selectedWorkspace.organizationId}:${selectedWorkspace.workspaceId}`;
    if (workspaceRecoveryKey.current === recoveryKey) return;
    workspaceRecoveryKey.current = recoveryKey;

    let cancelled = false;
    setRecoveringWorkspace(true);
    void fetch("/api/account/organizations", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Your workspaces could not be loaded.");
        if (cancelled) return;
        const organizations = (result.organizations ?? []) as AccountOrganization[];
        const organization = organizations.find((item) => item.workspaces.length > 0) ?? organizations[0];
        const workspace = organization?.workspaces[0];
        if (organization && workspace) {
          const next = `/?organization=${encodeURIComponent(organization.id)}&workspace=${encodeURIComponent(workspace.id)}`;
          const current = `/?organization=${encodeURIComponent(selectedWorkspace.organizationId)}&workspace=${encodeURIComponent(selectedWorkspace.workspaceId)}`;
          if (next !== current) {
            router.replace(next);
            return;
          }
        }
        router.replace("/workspaces");
      })
      .catch(() => {
        if (!cancelled) router.replace("/workspaces");
      })
      .finally(() => {
        if (!cancelled) setRecoveringWorkspace(false);
      });

    return () => { cancelled = true; };
  }, [
    selectedWorkspace,
    sessionPending,
    signedIn,
    projectsLoading,
    inaccessibleWorkspace,
    router,
  ]);

  async function createProject(project: Project) {
    if (projectsEndpoint) {
      setProjectsError("");
      try {
        const response = await fetch(projectsEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(project),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "The project could not be saved.");
        setWorkspaceProjects((current) => [result.project, ...current]);
      } catch (cause) {
        setProjectsError(cause instanceof Error ? cause.message : "The project could not be saved.");
        return;
      }
    } else {
      saveProjects([...projects, project]);
    }
    setShowForm(false);
    setActive("Projects");
  }

  async function deleteProject(id: Project["id"]) {
    setProjectsError("");
    setDeletingProjectId(id);
    try {
      if (projectsEndpoint) {
        const response = await fetch(`${projectsEndpoint}/${encodeURIComponent(String(id))}`, { method: "DELETE" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "The project could not be deleted.");
        setWorkspaceProjects((current) => current.filter((project) => project.id !== id));
        return;
      }
      saveProjects(projects.filter((project) => project.id !== id));
    } catch (cause) {
      setProjectsError(cause instanceof Error ? cause.message : "The project could not be deleted.");
    } finally {
      setDeletingProjectId(null);
    }
  }

  async function importLocalProjects() {
    if (!projectsEndpoint || localProjects.length === 0) return;
    setImportingLocalProjects(true);
    setImportStatus(null);
    let imported = 0;
    let skipped = 0;
    let rejected = 0;
    try {
      for (let start = 0; start < localProjects.length; start += 100) {
        const batch = localProjects.slice(start, start + 100);
        const response = await fetch(`${projectsEndpoint}/import-local`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(batch),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "The current batch could not be imported.");
        imported += result.importedCount;
        skipped += result.skippedCount;
        rejected += result.rejected.length;
      }
      const response = await fetch(projectsEndpoint, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error("Import batches completed, but the workspace project list could not be refreshed.");
      setWorkspaceProjects(result.projects);
      setImportStatus({
        kind: rejected > 0 ? "error" : "success",
        message: `Imported ${imported}; skipped ${skipped} already imported; ${rejected} invalid local record${rejected === 1 ? " needs" : "s need"} review. Your original browser copies were kept, and you can safely retry.`,
      });
    } catch (cause) {
      setImportStatus({
        kind: "error",
        message: `${cause instanceof Error ? cause.message : "Import was interrupted."} Some earlier batches may already be saved; your browser copies are intact, and retrying will skip projects already imported.`,
      });
    } finally {
      setImportingLocalProjects(false);
    }
  }

  function openProjectForm() {
    setActive("Projects");
    setShowForm(true);
  }

  function navigate(item: string) {
    if (VIDEO_PRODUCT_FOCUS) {
      const allowed = new Set(["Video Studio"]);
      if (!allowed.has(item)) {
        setActive("Video Studio");
        setShowForm(false);
        return;
      }
    }
    setActive(item);
    setShowForm(false);
  }

  function workspaceGate(title: string, detail: string, options?: { requireSignIn?: boolean }) {
    const showSignIn = options?.requireSignIn ?? !signedIn;
    return (
      <div className="oa-empty">
        <div>
          <strong>{title}</strong>
          <p>{detail}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "1rem" }}>
            {showSignIn ? (
              <Link href="/login?next=%2Fworkspaces" className="oa-btn oa-btn-primary">Sign in</Link>
            ) : null}
            <Link href="/" className={`oa-btn${showSignIn ? "" : " oa-btn-primary"}`}>
              {signedIn ? "Open your workspaces" : "Choose a workspace"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  function studioAccess(title: string, detail: string, studio: ReactNode) {
    if (recoveringWorkspace || (inaccessibleWorkspace && signedIn)) {
      return (
        <div className="oa-empty" role="status" aria-live="polite">
          <div>
            <strong>Opening a workspace you can access…</strong>
            <p>This link pointed at an organization you do not belong to. Switching to one of your workspaces.</p>
          </div>
        </div>
      );
    }
    if (!selectedWorkspace) {
      return workspaceGate(
        title,
        signedIn
          ? `${detail} Open one of your workspaces to continue.`
          : `${detail} Sign in, then open a workspace.`,
        { requireSignIn: !signedIn },
      );
    }
    if (projectsLoading || sessionPending) {
      return (
        <div className="oa-empty" role="status" aria-live="polite">
          <div>
            <strong>Checking workspace access…</strong>
            <p>Confirming your sign-in and workspace membership.</p>
          </div>
        </div>
      );
    }
    if (needsSignIn || (!signedIn && projectsError)) {
      return workspaceGate(
        "Sign in to open this workspace",
        projectsError || "Workspace tools require a signed-in account with access to this workspace.",
        { requireSignIn: true },
      );
    }
    if (projectsError) {
      return workspaceGate(
        "Workspace unavailable",
        projectsError,
        { requireSignIn: false },
      );
    }
    return studio;
  }

  return (
    <main className="oa-app">
      <div className="oa-shell">
        <Sidebar active={active} onNavigate={navigate} />

        <section className="oa-main">
          <div className="oa-mobile-nav" aria-label="Mobile studio navigation">
            {(VIDEO_PRODUCT_FOCUS
              ? ["Video Studio"]
              : ["Overview", "Video Studio", "Creative Studio", "Projects"]
            ).map((item) => (
              <button key={item} type="button" className="oa-nav-btn" aria-current={active === item ? "page" : undefined} onClick={() => navigate(item)}>
                {item === "Video Studio" ? "Video" : item === "Creative Studio" ? "Image" : item}
              </button>
            ))}
          </div>

          {active !== "Video Studio" ? (
            <header className="oa-topbar">
              <div>
                <p className="oa-crumb">Create › {showForm ? "New project" : active}</p>
                <h2>{showForm ? "Create a project" : active}</h2>
              </div>
              <div className="oa-top-actions">
                {active === "Video Studio" ? null : <PageNavActions />}
                {sessionPending ? null : signedIn ? (
                  <>
                    <span className="oa-btn oa-btn-ghost" style={{ pointerEvents: "none" }}>
                      {session?.user?.name || session?.user?.email || "Signed in"}
                    </span>
                  </>
                ) : (
                  <>
                    <Link href="/login?next=%2Fworkspaces" className="oa-btn oa-btn-ghost">Sign in</Link>
                    <Link href="/register" className="oa-btn">Create account</Link>
                  </>
                )}
              </div>
            </header>
          ) : null}

          <div className={`oa-content${active === "Video Studio" ? " oa-content-flush" : ""}`}>
            {selectedWorkspace && active !== "Video Studio" && !needsSignIn && !inaccessibleWorkspace ? (
              <p className="oa-alert oa-alert-info">
                Workspace: <strong>{workspaceName || (projectsLoading ? "Loading…" : "Selected")}</strong>
                {" · "}Creations stay in this workspace.
              </p>
            ) : null}
            {projectsError && !inaccessibleWorkspace && active !== "Video Studio" && active !== "Creative Studio" && active !== "Content Drafts" && active !== "Design Studio" ? (
              <p className="oa-alert oa-alert-error" role="alert">{projectsError}</p>
            ) : null}
            {active === "Content Drafts" ? (
              studioAccess(
                "Open a workspace for Script / Content Drafts",
                "Drafts are saved so authorized members can collaborate.",
                selectedWorkspace ? (
                  <ContentDraftStudio organizationId={selectedWorkspace.organizationId} workspaceId={selectedWorkspace.workspaceId} />
                ) : null,
              )
            ) : active === "Design Studio" ? (
              studioAccess(
                "Open a workspace for Design Studio",
                "Editable designs are saved to the workspace.",
                selectedWorkspace ? (
                  <DesignStudio organizationId={selectedWorkspace.organizationId} workspaceId={selectedWorkspace.workspaceId} />
                ) : null,
              )
            ) : active === "Creative Studio" ? (
              studioAccess(
                "Open a workspace for Image / Creative Studio",
                "Creatives and shared images stay private to the workspace.",
                selectedWorkspace ? (
                  <CreativeStudio organizationId={selectedWorkspace.organizationId} workspaceId={selectedWorkspace.workspaceId} />
                ) : null,
              )
            ) : active === "Video Studio" ? (
              studioAccess(
                "Open a workspace for Video Studio",
                "Video projects and exports are saved with member-level access.",
                selectedWorkspace ? (
                  <VideoStudio organizationId={selectedWorkspace.organizationId} workspaceId={selectedWorkspace.workspaceId} />
                ) : null,
              )
            ) : showForm ? (
              <ProjectForm
                onSave={createProject}
                onCancel={() => setShowForm(false)}
              />
            ) : active === "Projects" ? (
              <ProjectList
                projects={projects}
                onCreate={() => setShowForm(true)}
                onDelete={deleteProject}
                loading={projectsLoading}
                deletingId={deletingProjectId}
                localProjectCount={selectedWorkspace ? localProjects.length : 0}
                importingLocalProjects={importingLocalProjects}
                importStatus={importStatus}
                onImportLocalProjects={selectedWorkspace ? importLocalProjects : undefined}
              />
            ) : (
              <Overview
                projectCount={projects.length}
                onCreateProject={openProjectForm}
                onOpenVideo={() => navigate("Video Studio")}
                onOpenCreative={() => navigate("Creative Studio")}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
