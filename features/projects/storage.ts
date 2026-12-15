import type { Project } from "./types";

const STORAGE_KEY = "universal-ai-projects";
const PROJECTS_UPDATED_EVENT = "universal-ai-projects-updated";
const EMPTY_PROJECTS: Project[] = [];

let cachedProjects: Project[] | null = null;

function isProject(value: unknown): value is Project {
  if (typeof value !== "object" || value === null) return false;

  const project = value as Record<string, unknown>;
  return (
    typeof project.id === "number" &&
    typeof project.name === "string" &&
    typeof project.industry === "string" &&
    typeof project.brand === "string" &&
    typeof project.audience === "string" &&
    typeof project.language === "string" &&
    Array.isArray(project.contentTypes) &&
    project.contentTypes.every((type) => typeof type === "string") &&
    typeof project.frequency === "string"
  );
}

function readProjects(): Project[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return EMPTY_PROJECTS;

    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter(isProject) : EMPTY_PROJECTS;
  } catch {
    return EMPTY_PROJECTS;
  }
}

export function getProjectsSnapshot(): Project[] {
  if (typeof window === "undefined") return EMPTY_PROJECTS;
  cachedProjects ??= readProjects();
  return cachedProjects;
}

export function getServerProjectsSnapshot(): Project[] {
  return EMPTY_PROJECTS;
}

export function subscribeToProjects(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  function handleStorageChange(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedProjects = null;
      listener();
    }
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(PROJECTS_UPDATED_EVENT, listener);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(PROJECTS_UPDATED_EVENT, listener);
  };
}

export function saveProjects(projects: Project[]): void {
  cachedProjects = projects;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Keep the projects available for the current session if storage is unavailable.
  }

  window.dispatchEvent(new Event(PROJECTS_UPDATED_EVENT));
}
