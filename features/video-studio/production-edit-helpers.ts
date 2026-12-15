/**
 * Conventional production editing helpers used while owned AI worker is unavailable.
 * Assign kit media, seed captions from narration, and report timeline readiness.
 */

import type { VideoScene } from "./service";
import type { MediaAssetRole, ProductionMediaKit } from "./media-roles";
import { planTimelineTransitions } from "./timeline-transitions";

const VISUAL_ROLES: MediaAssetRole[] = [
  "primary-image",
  "product-photo",
  "character-reference",
  "style-reference",
  "b-roll-video",
  "source-video",
  "reference-other",
];

const VOICE_ROLES: MediaAssetRole[] = ["voice-audio"];

/** Apply explicit sceneIndexes from the kit, then fill remaining empty slots round-robin. */
export function assignKitAssetsToScenes(
  scenes: VideoScene[],
  kit: ProductionMediaKit,
): VideoScene[] {
  if (!kit.selected.length) return scenes.map((scene) => cloneScene(scene));
  const next = scenes.map((scene) => cloneScene(scene));

  for (const item of kit.selected) {
    for (const sceneIndex of item.sceneIndexes || []) {
      const scene = next[sceneIndex];
      if (!scene) continue;
      if (VOICE_ROLES.includes(item.role)) {
        scene.voiceoverAssetReference = item.assetId;
      } else if (item.role === "logo" || item.role === "music-audio") {
        continue;
      } else {
        scene.assetReference = item.assetId;
      }
    }
  }

  const visualPool = kit.selected
    .filter((item) => VISUAL_ROLES.includes(item.role))
    .map((item) => item.assetId);
  const voicePool = kit.selected
    .filter((item) => VOICE_ROLES.includes(item.role))
    .map((item) => item.assetId);
  let visualCursor = 0;
  let voiceCursor = 0;
  return next.map((scene) => {
    if (!scene.assetReference && visualPool.length) {
      scene.assetReference = visualPool[visualCursor % visualPool.length]!;
      visualCursor += 1;
    }
    if (!scene.voiceoverAssetReference && voicePool.length) {
      scene.voiceoverAssetReference = voicePool[voiceCursor % voicePool.length]!;
      voiceCursor += 1;
    }
    return scene;
  });
}

/** @deprecated Prefer assignKitAssetsToScenes — kept for call-site clarity. */
export function assignKitAssetsToEmptyScenes(
  scenes: VideoScene[],
  kit: ProductionMediaKit,
): VideoScene[] {
  return assignKitAssetsToScenes(scenes, kit);
}

/** Seed one full-scene caption from narration when cues are empty. */
export function seedCaptionsFromNarration(scenes: VideoScene[]): VideoScene[] {
  return scenes.map((scene) => {
    if (scene.captionCues.length || !scene.narration.trim()) {
      return cloneScene(scene);
    }
    return {
      ...cloneScene(scene),
      captionCues: [{
        startSeconds: 0,
        endSeconds: Math.max(0.5, scene.durationSeconds),
        text: scene.narration.trim().slice(0, 500),
      }],
    };
  });
}

export function describeConventionalProductionReadiness(input: {
  scenes: VideoScene[];
  hasMusic: boolean;
  hasLogo: boolean;
}) {
  const missingVisual = input.scenes.filter((scene) => !scene.assetReference).length;
  const withVoice = input.scenes.filter((scene) => scene.voiceoverAssetReference).length;
  const withCaptions = input.scenes.filter((scene) => scene.captionCues.length > 0 || scene.narration.trim()).length;
  const plan = planTimelineTransitions(input.scenes);
  return {
    sceneCount: input.scenes.length,
    missingVisual,
    withVoice,
    withCaptions,
    hasMusic: input.hasMusic,
    hasLogo: input.hasLogo,
    finishedDurationSeconds: plan.finishedDurationSeconds,
    rawDurationSeconds: plan.rawDurationSeconds,
    usesOverlappingXfade: plan.usesOverlappingXfade,
    canConventionalExport: input.scenes.length > 0 && missingVisual === 0,
    honesty: "Conventional FFmpeg path only. Owned Wan worker remains unavailable until URL + approval are configured — no public inference.",
  };
}

function cloneScene(scene: VideoScene): VideoScene {
  return {
    ...scene,
    captionCues: scene.captionCues.map((cue) => ({ ...cue })),
  };
}
