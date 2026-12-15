import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { VideoGenerationProvider } from "../types";
import { requireApproval, type EnvMap } from "./approval";

export type Wan21InferencePlan = {
  mode: string;
  generateScript: string;
  home: string;
  prompt: string;
  durationSeconds: number;
  aspectRatio: string;
  sourceAssetIds: string[];
  plannedCommand: string[];
  blockedReason: string;
  weightsPresentHint: string;
};

/** Builds an inference plan for local Wan without downloading weights or starting generate.py. */
export function buildWan21InferencePlan(home: string, input: {
  mode: string;
  prompt: string;
  durationSeconds: number;
  aspectRatio: string;
  sourceAssetIds: string[];
}): Wan21InferencePlan {
  const generateScript = path.join(home, "generate.py");
  const plannedCommand = [
    "python", generateScript,
    "--task", input.mode === "IMAGE_TO_VIDEO" ? "i2v" : "t2v",
    "--size", input.aspectRatio === "9:16" ? "720*1280" : "1280*720",
    "--frame_num", String(Math.max(16, Math.min(81, Math.round(input.durationSeconds * 16)))),
    "--prompt", input.prompt.slice(0, 500),
  ];
  if (input.mode === "IMAGE_TO_VIDEO" && input.sourceAssetIds[0]) {
    plannedCommand.push("--image", input.sourceAssetIds[0]);
  }
  return {
    mode: input.mode,
    generateScript,
    home,
    prompt: input.prompt,
    durationSeconds: input.durationSeconds,
    aspectRatio: input.aspectRatio,
    sourceAssetIds: input.sourceAssetIds,
    plannedCommand,
    blockedReason: "CUDA weights and a measured GPU host are required. Plan written only; generate.py was not launched; no weights were downloaded.",
    weightsPresentHint: existsSync(path.join(home, "weights")) || existsSync(path.join(home, "ckpts"))
      ? "A weights/ckpts directory exists under WAN21_HOME — still requires explicit load approval before inference."
      : "No weights/ckpts directory detected under WAN21_HOME.",
  };
}

/** Local Wan2.1 CLI host. Never downloads weights; requires WAN21_HOME + approval. */
export function createWan21LocalProvider(environment: EnvMap = process.env): VideoGenerationProvider | null {
  const home = environment.WAN21_HOME?.trim();
  if (!home || !existsSync(home)) return null;
  const generateScript = path.join(home, "generate.py");
  if (!existsSync(generateScript)) return null;
  const plans = new Map<string, Wan21InferencePlan>();

  return {
    id: "wan21-local",
    label: "Local Wan2.1 CLI",
    capabilities: {
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO"],
      aspectRatios: ["16:9", "9:16"],
      resolutions: ["HD"],
      maxDurationSeconds: 5,
      voiceLanguages: [],
      voiceGenders: [],
      presenterStyles: [],
      supportsCancellation: false,
    },
    async submit(input) {
      requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Local Wan2.1 generation", environment);
      const plan = buildWan21InferencePlan(home, {
        mode: input.mode,
        prompt: input.prompt,
        durationSeconds: input.durationSeconds,
        aspectRatio: input.aspectRatio,
        sourceAssetIds: input.sourceAssetIds,
      });
      const planId = `wan21-plan-${Date.now()}`;
      plans.set(planId, plan);
      const planDir = path.join(process.cwd(), ".local-media", "ai-inference-plans");
      await mkdir(planDir, { recursive: true });
      await writeFile(path.join(planDir, `${planId}.json`), JSON.stringify({ ...plan, createdAt: new Date().toISOString() }, null, 2));
      throw new Error(`${plan.blockedReason} Inference plan saved as ${planId}. ${plan.weightsPresentHint}`);
    },
    async getJob() {
      throw new Error("No local Wan2.1 job exists until an approved CLI run is started.");
    },
    async cancel() {
      throw new Error("No local Wan2.1 job to cancel.");
    },
    async readOutput() {
      throw new Error("No local Wan2.1 output exists.");
    },
  } satisfies VideoGenerationProvider;
}
