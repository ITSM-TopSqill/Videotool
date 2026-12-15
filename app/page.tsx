import { Suspense } from "react";
import Dashboard from "@/components/dashboard/dashboard";
import { StudioHome } from "@/components/landing/studio-home";

/** Non-interactive shell only — never mount Dashboard here (avoids a permanent duplicate .oa-app client tree). */
function DashboardLoadingShell() {
  return (
    <main className="oa-loading-shell" aria-busy="true" aria-live="polite">
      <p className="oa-crumb">Universal AI Studio</p>
      <h1>Loading studio…</h1>
      <p>Preparing your workspace.</p>
    </main>
  );
}

async function WorkspaceDashboard({
  searchParams,
}: {
  searchParams: Promise<{ organization?: string; workspace?: string }>;
}) {
  const { organization, workspace } = await searchParams;
  if (!organization || !workspace) return <StudioHome />;
  return (
    <Dashboard
      selectedWorkspace={{ organizationId: organization, workspaceId: workspace }}
    />
  );
}

export default function Home(props: {
  searchParams: Promise<{ organization?: string; workspace?: string }>;
}) {
  return (
    <Suspense fallback={<DashboardLoadingShell />}>
      <WorkspaceDashboard searchParams={props.searchParams} />
    </Suspense>
  );
}
