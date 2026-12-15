"use client";

import { useSyncExternalStore } from "react";
import {
  getProjectsSnapshot,
  getServerProjectsSnapshot,
  subscribeToProjects,
} from "./storage";

export function useProjects() {
  return useSyncExternalStore(
    subscribeToProjects,
    getProjectsSnapshot,
    getServerProjectsSnapshot
  );
}
