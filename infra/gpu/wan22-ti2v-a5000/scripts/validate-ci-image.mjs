#!/usr/bin/env node
/**
 * Documents / drives no-spend CI validation for the Wan worker image.
 * Does not rent GPUs or download model weights.
 *
 * If Docker is available: builds Dockerfile.ci and runs pytest in the container.
 * If Docker is missing: exits 0 after printing the pytest fallback (already run in unit CI).
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dockerfileCi = join(root, "Dockerfile.ci");

function hasDocker() {
  const r = spawnSync("docker", ["version", "--format", "{{.Server.Version}}"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  return r.status === 0 && Boolean((r.stdout || "").trim());
}

console.log("Wan22 worker — no-spend image validation");
console.log(JSON.stringify({
  dockerfileCiExists: existsSync(dockerfileCi),
  dockerAvailable: hasDocker(),
  weightsDownload: false,
  gpuRental: false,
}, null, 2));

if (!existsSync(dockerfileCi)) {
  console.error("Dockerfile.ci missing");
  process.exit(1);
}

if (!hasDocker()) {
  console.log("Docker not available on this host.");
  console.log("Fallback: run pytest + gpu-infra unit tests (no image build).");
  console.log("  python -m pytest infra/gpu/wan22-ti2v-a5000/tests/test_worker.py -q");
  console.log("  npx tsx --test tests/gpu-infra.test.ts");
  console.log("Or enable .github/workflows/wan22-worker-ci.yml on a push.");
  process.exit(0);
}

const build = spawnSync(
  "docker",
  ["build", "-f", "Dockerfile.ci", "-t", "uas-wan22-ti2v:ci", "."],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);
if (build.status !== 0) process.exit(build.status ?? 1);

const run = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "-e",
    "WORKER_ALLOW_INSECURE_TEST=true",
    "-e",
    "WORKER_AUTH_TOKEN=test-token-with-24-chars-min",
    "uas-wan22-ti2v:ci",
  ],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(run.status ?? 1);
