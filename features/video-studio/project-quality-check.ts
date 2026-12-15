import type { VideoProjectInput, VideoScene } from "./service";
import { getRenderDimensions, validateExportDimensions } from "./render-dimensions";
import { getVideoTimeline } from "./scenes";

export type QualitySeverity = "error" | "warning" | "info";

export type QualityFinding = {
  id: string;
  severity: QualitySeverity;
  category:
    | "scenes"
    | "media"
    | "audio"
    | "subtitles"
    | "timing"
    | "aspect"
    | "export"
    | "ai_honesty"
    | "integrity";
  message: string;
  /** Concrete next step the user can take in the Studio UI. */
  action?: string;
  sceneIndex?: number;
};

export type ProjectQualityReport = {
  checkedAt: string;
  blockingErrors: number;
  warnings: number;
  infos: number;
  canRequestConventionalRender: boolean;
  findings: QualityFinding[];
  summary: string;
};

function finding(
  id: string,
  severity: QualitySeverity,
  category: QualityFinding["category"],
  message: string,
  options?: { sceneIndex?: number; action?: string },
): QualityFinding {
  return {
    id,
    severity,
    category,
    message,
    ...(options?.sceneIndex === undefined ? {} : { sceneIndex: options.sceneIndex }),
    ...(options?.action ? { action: options.action } : {}),
  };
}

function cueOverlap(scene: VideoScene): boolean {
  const cues = [...scene.captionCues].sort((a, b) => a.startSeconds - b.startSeconds);
  for (let i = 1; i < cues.length; i += 1) {
    const prev = cues[i - 1]!;
    const next = cues[i]!;
    if (next.startSeconds < prev.endSeconds) return true;
  }
  return false;
}

/**
 * Pure preflight QA for Video Studio projects.
 * Conventional readiness only — never claims generative AI quality or lip-sync scores.
 */
export function runProjectQualityCheck(
  project: VideoProjectInput,
  options?: {
    knownAssetIds?: Set<string>;
    providerSupports4k?: boolean;
    maxVerifiedDurationSeconds?: number;
    /** Optional measured/export pixels to cross-check against the renderer contract. */
    expectedExportPixels?: { width: number; height: number };
  },
): ProjectQualityReport {
  const findings: QualityFinding[] = [];
  const assets = options?.knownAssetIds;
  const maxDuration = options?.maxVerifiedDurationSeconds ?? 1800;

  if (!project.scenes.length) {
    findings.push(finding("scenes.empty", "error", "scenes", "No storyboard scenes — conventional render cannot start.", {
      action: "Open Storyboard and add a scene, or use a mode prepare action to build scenes.",
    }));
  }

  if (project.durationSeconds > maxDuration) {
    findings.push(finding(
      "timing.duration_cap",
      "error",
      "timing",
      `Target duration ${project.durationSeconds}s exceeds the verified conventional cap (${maxDuration}s).`,
      { action: "Lower Duration (seconds) in Brief to the verified cap or below." },
    ));
  }

  if (project.exportResolution === "4K" && options?.providerSupports4k === false) {
    findings.push(finding("export.4k_unverified", "error", "export", "4K is requested but not verified for the active renderer.", {
      action: "Set Export target to HD or Full HD in Brief.",
    }));
  } else if (project.exportResolution === "4K") {
    findings.push(finding("export.4k_caution", "warning", "export", "4K export is requested. Treat as unverified until a measured MP4 at 4K exists for this engine.", {
      action: "Prefer HD/Full HD for production until 4K is validated.",
    }));
  }

  try {
    const expected = getRenderDimensions(project.aspectRatio, project.exportResolution);
    findings.push(finding(
      "export.expected_pixels",
      "info",
      "export",
      `Conventional export target pixels: ${expected.width}×${expected.height} (${project.exportResolution} · ${project.aspectRatio}). Native AI resolution may be lower — upscale is not native 4K.`,
      { action: "Confirm Quality layers in the production kit before Generate AI." },
    ));
    if (options?.expectedExportPixels
      && !validateExportDimensions(options.expectedExportPixels, expected)) {
      findings.push(finding("export.pixel_mismatch", "error", "export", "Preflight expected pixels do not match the renderer dimension contract.", {
        action: "Re-select aspect ratio and export resolution, then re-run QA.",
      }));
    }
  } catch (error) {
    findings.push(finding("export.dimension_contract", "error", "export", error instanceof Error ? error.message : "Export dimension contract failed.", {
      action: "Choose a supported aspect ratio and HD/Full HD/4K export target.",
    }));
  }

  const allowedAspect = new Set(["16:9", "9:16", "1:1", "4:5", "3:2"]);
  if (!allowedAspect.has(project.aspectRatio)) {
    findings.push(finding("aspect.unsupported", "error", "aspect", `Aspect ratio ${project.aspectRatio} is not in the supported export set.`, {
      action: "Choose 16:9, 9:16, 1:1, 4:5, or 3:2 in Brief or apply a delivery preset.",
    }));
  }

  const timeline = getVideoTimeline(project.scenes, project.durationSeconds);
  if (timeline.overrunSeconds > 0) {
    findings.push(finding(
      "timing.overrun",
      "warning",
      "timing",
      `Planned scenes overrun the target by ${timeline.overrunSeconds}s (${timeline.plannedSeconds}s planned of ${timeline.targetDurationSeconds}s).`,
      { action: "Shorten scene durations or raise the project Duration target." },
    ));
  } else if (timeline.remainingSeconds >= 5 && project.scenes.length) {
    findings.push(finding(
      "timing.underfilled",
      "info",
      "timing",
      `${timeline.remainingSeconds}s of target duration is still unassigned to scenes.`,
      { action: "Add scenes or extend scene durations in Storyboard." },
    ));
  }

  let missingMedia = 0;
  let missingVoice = 0;
  for (const [index, scene] of project.scenes.entries()) {
    if (!scene.assetReference.trim()) {
      missingMedia += 1;
      findings.push(finding("media.missing_scene_asset", "error", "media", `Scene ${index + 1} has no uploaded image/video reference.`, {
        sceneIndex: index,
        action: "Open Storyboard → Scene media, or run the mode prepare action that attaches library assets.",
      }));
    } else if (assets && !assets.has(scene.assetReference)) {
      findings.push(finding("media.unknown_asset", "error", "media", `Scene ${index + 1} references media that is not in the workspace library.`, {
        sceneIndex: index,
        action: "Re-select media from the workspace library or upload a replacement.",
      }));
    }

    if (scene.sourceEndSeconds !== null && scene.sourceEndSeconds <= scene.sourceStartSeconds) {
      findings.push(finding("media.clip_window", "error", "media", `Scene ${index + 1} clip end must be later than clip start.`, {
        sceneIndex: index,
        action: "Fix Clip start/end on that scene in Storyboard.",
      }));
    }

    for (const [cueIndex, cue] of scene.captionCues.entries()) {
      if (cue.endSeconds <= cue.startSeconds) {
        findings.push(finding(`subtitles.cue_order_${index}_${cueIndex}`, "error", "subtitles", `Scene ${index + 1} caption cue ${cueIndex + 1} ends before it starts.`, {
          sceneIndex: index,
          action: "Edit caption cues as start,end,text with end > start.",
        }));
      }
      if (cue.endSeconds > scene.durationSeconds + 0.05) {
        findings.push(finding(`subtitles.cue_overflow_${index}_${cueIndex}`, "warning", "subtitles", `Scene ${index + 1} caption cue ${cueIndex + 1} extends past the scene duration.`, {
          sceneIndex: index,
          action: "Shorten the cue end time or lengthen the scene duration.",
        }));
      }
    }
    if (cueOverlap(scene)) {
      findings.push(finding(`subtitles.overlap_${index}`, "warning", "subtitles", `Scene ${index + 1} has overlapping caption cues.`, {
        sceneIndex: index,
        action: "Adjust cue ranges so they do not overlap.",
      }));
    }

    if (project.voiceoverSettings.enabled && !scene.voiceoverAssetReference.trim() && !scene.narration.trim()) {
      missingVoice += 1;
    }

    if (scene.presenterMode !== "none" && !project.presenterSettings.enabled) {
      findings.push(finding(`ai.presenter_scene_${index}`, "info", "ai_honesty", `Scene ${index + 1} requests a presenter mode, but AI presenters are not generated without an approved provider.`, {
        sceneIndex: index,
        action: "Keep presenter as preference only, or set Presenter mode to none until a provider is approved.",
      }));
    }
  }

  if (missingMedia > 0) {
    findings.push(finding("media.missing_summary", "error", "media", `${missingMedia} scene(s) lack media — FFmpeg cannot assemble them.`, {
      action: "Attach media to every scene before Export MP4.",
    }));
  }

  if (project.voiceoverSettings.enabled && missingVoice === project.scenes.length && project.scenes.length > 0) {
    findings.push(finding("audio.voice_enabled_empty", "warning", "audio", "Voiceover is enabled but no scene has a recorded voice clip or narration text.", {
      action: "Upload audio and assign per scene, add narration, or disable Include recorded voice clips.",
    }));
  }

  if (project.musicSettings.choice.startsWith("asset:")) {
    const musicId = project.musicSettings.choice.slice("asset:".length);
    if (assets && musicId && !assets.has(musicId)) {
      findings.push(finding("audio.music_missing", "error", "audio", "Selected music asset is not in the workspace library.", {
        action: "Re-select music under Voice & brand or upload a new audio file.",
      }));
    }
  }

  if (project.brandingSettings.enabled && project.brandingSettings.logoReference) {
    if (assets && !assets.has(project.brandingSettings.logoReference)) {
      findings.push(finding("media.logo_missing", "error", "media", "Branding logo reference is not in the workspace library.", {
        action: "Pick a workspace logo image or clear the logo selection.",
      }));
    }
  }

  if (project.subtitleSettings.enabled && project.scenes.every((scene) => scene.captionCues.length === 0)) {
    findings.push(finding("subtitles.enabled_empty", "warning", "subtitles", "Subtitles are enabled but no caption cues are defined on any scene.", {
      action: "Add caption cues in Storyboard or disable Subtitles requested.",
    }));
  }

  findings.push(finding(
    "export.codec_policy",
    "info",
    "export",
    "Conventional export targets H.264 video + AAC audio in MP4 when the local FFmpeg worker succeeds — not a generative AI encode.",
  ));

  findings.push(finding(
    "ai.honesty",
    "info",
    "ai_honesty",
    "This QA report does not score generative AI, lip-sync, flicker, or neural enhancement. Those remain blocked until approved remote inference produces measured outputs.",
  ));

  if (project.creationMode === "long-video-repurposing" && project.reelCollection.reels.length === 0) {
    findings.push(finding("scenes.reels_empty", "warning", "scenes", "Long-video mode has no reel candidates yet.", {
      action: "Enter manual highlight ranges, or paste transcript cues and run heuristic scoring (not ASR).",
    }));
  }

  const supportedProfiles = ["16:9", "9:16", "1:1", "4:5"];
  if (supportedProfiles.includes(project.aspectRatio)) {
    findings.push(finding("aspect.profile_ok", "info", "aspect", `Aspect ${project.aspectRatio} × ${project.exportResolution} is a supported delivery profile for conventional export.`));
  }

  const blockingErrors = findings.filter((item) => item.severity === "error").length;
  const warnings = findings.filter((item) => item.severity === "warning").length;
  const infos = findings.filter((item) => item.severity === "info").length;

  return {
    checkedAt: new Date().toISOString(),
    blockingErrors,
    warnings,
    infos,
    canRequestConventionalRender: blockingErrors === 0 && project.scenes.length > 0,
    findings,
    summary: blockingErrors
      ? `${blockingErrors} blocking issue(s) — fix before conventional export.`
      : warnings
        ? `Ready for conventional export with ${warnings} warning(s).`
        : "Ready for conventional export — no blocking issues.",
  };
}
