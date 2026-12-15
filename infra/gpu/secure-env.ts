import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type GpuEnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

const SECRET_KEY_PATTERN = /^(RUNPOD_API_KEY|HF_TOKEN|HUGGING_FACE_HUB_TOKEN|WORKER_AUTH_TOKEN|OWNED_INFERENCE_WORKER_TOKEN|BETTER_AUTH_SECRET)$/i;

/**
 * Loads operator secrets for GPU pilot scripts.
 * Precedence: process environment wins, then uncommitted `.env.local`.
 * Never logs raw secret values.
 */
export function loadSecureOperatorEnv(options?: {
  cwd?: string;
  environment?: GpuEnvMap;
  envLocalPath?: string;
}): Record<string, string | undefined> {
  const cwd = options?.cwd ?? process.cwd();
  const merged: Record<string, string | undefined> = { ...(options?.environment ?? process.env) };
  const envLocalPath = options?.envLocalPath ?? resolve(cwd, ".env.local");
  if (existsSync(envLocalPath)) {
    const parsed = parseDotEnv(readFileSync(envLocalPath, "utf8"));
    for (const [key, value] of Object.entries(parsed)) {
      // Process/explicit env wins. Empty string stays empty (treated as intentionally unset).
      if (merged[key] === undefined) merged[key] = value;
    }
  }
  return merged;
}

export function parseDotEnv(contents: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/** Returns whether a secret is present without exposing its value. */
export function secretPresence(environment: GpuEnvMap, key: string): { present: boolean; length: number } {
  const value = environment[key]?.trim() || "";
  return { present: value.length > 0, length: value.length };
}

/** Redacts secret-shaped values from free-form text before logging. */
export function redactSecrets(text: string, environment: GpuEnvMap = process.env): string {
  let out = text;
  for (const [key, value] of Object.entries(environment)) {
    if (!SECRET_KEY_PATTERN.test(key) || !value || value.length < 8) continue;
    out = out.split(value).join(`[REDACTED:${key}]`);
  }
  out = out.replace(/api[_-]?key[=:]\s*["']?[^"'&\s]+/gi, "api_key=[REDACTED]");
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [REDACTED]");
  return out;
}

export function assertNotBrowserBundle(): void {
  if (typeof window !== "undefined") {
    throw new Error("GPU operator secrets and RunPod clients must never load in browser code.");
  }
}

export function isSecretEnvKey(key: string): boolean {
  return SECRET_KEY_PATTERN.test(key);
}
