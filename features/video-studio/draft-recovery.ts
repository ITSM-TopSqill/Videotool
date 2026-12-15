/**
 * Local draft autosave recovery helpers (browser localStorage).
 * Server autosave remains authoritative once a project id exists.
 */

export type RecoverableVideoDraft = {
  version: 1;
  savedAt: string;
  organizationId: string;
  workspaceId: string;
  projectId: string | null;
  title: string;
  payload: unknown;
};

const PREFIX = "uas.video.draft.v1";

export function draftStorageKey(organizationId: string, workspaceId: string, projectId?: string | null) {
  return `${PREFIX}:${organizationId}:${workspaceId}:${projectId || "new"}`;
}

export function buildRecoverableDraft(input: {
  organizationId: string;
  workspaceId: string;
  projectId?: string | null;
  title: string;
  payload: unknown;
}): RecoverableVideoDraft {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    organizationId: input.organizationId,
    workspaceId: input.workspaceId,
    projectId: input.projectId || null,
    title: (input.title || "Untitled video").slice(0, 120),
    payload: input.payload,
  };
}

export function serializeRecoverableDraft(draft: RecoverableVideoDraft): string {
  return JSON.stringify(draft);
}

export function parseRecoverableDraft(raw: string | null | undefined): RecoverableVideoDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RecoverableVideoDraft;
    if (parsed?.version !== 1 || typeof parsed.savedAt !== "string" || !parsed.organizationId || !parsed.workspaceId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Pure helper used by UI + tests — storage adapter injected. */
export function writeDraftToStorage(
  storage: { setItem(key: string, value: string): void },
  draft: RecoverableVideoDraft,
) {
  storage.setItem(draftStorageKey(draft.organizationId, draft.workspaceId, draft.projectId), serializeRecoverableDraft(draft));
}

export function readDraftFromStorage(
  storage: { getItem(key: string): string | null },
  organizationId: string,
  workspaceId: string,
  projectId?: string | null,
): RecoverableVideoDraft | null {
  return parseRecoverableDraft(storage.getItem(draftStorageKey(organizationId, workspaceId, projectId)));
}

export function clearDraftFromStorage(
  storage: { removeItem(key: string): void },
  organizationId: string,
  workspaceId: string,
  projectId?: string | null,
) {
  storage.removeItem(draftStorageKey(organizationId, workspaceId, projectId));
}
