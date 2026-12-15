import { existsSync } from "node:fs";
import type { MediaProviderStatus } from "@/features/ai-media/types";
import { isApproved, requireApproval, type EnvMap } from "@/features/ai-video/adapters/approval";

export type PresenterProvider = {
  id: string;
  label: string;
  styles: string[];
  submit(input: { script: string; voiceAssetUrl?: string; avatarId?: string }): Promise<{ providerJobId: string }>;
};

/** Consent + approval gate before any presenter/avatar/lip-sync provider submit. */
export function assertPresenterJobAllowed(input: {
  likenessConsentGranted?: boolean;
  environment?: EnvMap;
}) {
  const environment = input.environment || process.env;
  requireApproval("PRESENTER_PROVIDER_APPROVED", "Presenter / avatar generation", environment);
  if (!input.likenessConsentGranted) {
    throw new Error("Likeness/voice consent must be granted on the project before presenter, avatar, or lip-sync jobs.");
  }
}

export function discoverPresenterProvider(environment: EnvMap = process.env): PresenterProvider | null {
  const kind = (environment.PRESENTER_PROVIDER?.trim() || "").toLowerCase();

  if (kind === "fixture") {
    return {
      id: "fixture-presenter",
      label: "Fixture presenter / lip-sync",
      styles: ["talking-avatar", "lip-sync"],
      async submit(input) {
        requireApproval("PRESENTER_PROVIDER_APPROVED", "Fixture presenter", environment);
        if (!input.script.trim()) throw new Error("Presenter script is required.");
        return { providerJobId: `fixture-presenter-${Date.now()}` };
      },
    };
  }

  if (kind === "runway-avatar" || environment.RUNWAY_API_KEY?.trim() || environment.VIDEO_AI_API_KEY?.trim()) {
    const apiKey = environment.RUNWAY_API_KEY?.trim() || environment.VIDEO_AI_API_KEY?.trim();
    if (!apiKey) return null;
    const baseUrl = (environment.VIDEO_AI_BASE_URL?.trim() || "https://api.dev.runwayml.com").replace(/\/$/, "");
    return {
      id: "runway-avatar",
      label: "Runway Avatar Videos",
      styles: ["talking-avatar"],
      async submit(input) {
        requireApproval("PRESENTER_PROVIDER_APPROVED", "Runway avatar videos", environment);
        const response = await fetch(`${baseUrl}/v1/avatar_videos`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "X-Runway-Version": "2024-11-06",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            character: input.avatarId ? { type: "avatar", avatarId: input.avatarId } : undefined,
            speech: input.voiceAssetUrl
              ? { type: "audio", audioUri: input.voiceAssetUrl }
              : { type: "text", text: input.script.slice(0, 4000) },
          }),
        });
        const body = await response.json() as { id?: string; error?: unknown };
        if (!response.ok || !body.id) throw new Error(`Runway avatar submit failed (${response.status}).`);
        return { providerJobId: body.id };
      },
    };
  }
  if (kind === "musetalk" || environment.MUSETALK_HOME?.trim()) {
    const home = environment.MUSETALK_HOME?.trim();
    if (!home || !existsSync(home)) return null;
    return {
      id: "musetalk",
      label: "MuseTalk local lip-sync",
      styles: ["lip-sync"],
      async submit() {
        requireApproval("PRESENTER_PROVIDER_APPROVED", "MuseTalk", environment);
        throw new Error("MuseTalk home is configured, but weights/runtime were not approved. No presenter video was generated.");
      },
    };
  }
  return null;
}

export function resolvePresenterCapabilityStatus(environment: EnvMap = process.env): MediaProviderStatus {
  const provider = discoverPresenterProvider(environment);
  if (!provider) {
    return {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "No AI presenter/avatar provider is configured. See docs/VIDEO_AI_ENGINES.md (Runway avatar_videos or MuseTalk).",
    };
  }
  if (!isApproved("PRESENTER_PROVIDER_APPROVED", environment)) {
    return {
      configured: false,
      providerId: provider.id,
      label: provider.label,
      capabilities: { styles: provider.styles },
      message: `Presenter adapter "${provider.label}" is installed but PRESENTER_PROVIDER_APPROVED is not true.`,
    };
  }
  return {
    configured: true,
    providerId: provider.id,
    label: provider.label,
    capabilities: { styles: provider.styles },
    message: `Presenter adapter "${provider.label}" is approved for live avatar jobs.`,
  };
}
