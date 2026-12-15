/**
 * Client-side helpers so a late autosave response cannot clobber newer edits.
 */

export function shouldApplySaveResult(options: {
  requestEpoch: number;
  currentEpoch: number;
  requestProjectId: string;
  currentProjectId: string | undefined;
}) {
  if (!options.currentProjectId || options.requestProjectId !== options.currentProjectId) return false;
  return options.requestEpoch === options.currentEpoch;
}

export function isStaleProjectConflict(message: string) {
  return /updated elsewhere|stale|conflict|newer version/i.test(message);
}
