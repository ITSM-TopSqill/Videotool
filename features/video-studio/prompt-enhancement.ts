import { randomUUID } from "node:crypto";
import { resolveTextProvider } from "@/features/ai-text/providers";
import type { MediaUnderstandingReport, PromptEnhancementSource, PromptVersionRecord, SelectedMediaItem } from "./media-roles";
import { getVideoProductionCategory } from "./production-categories";
import { buildConsistencyConstraints } from "./consistency";
import type { ProductionReferencePacks } from "./reference-packs";

export type PromptEnhancementInput = {
  originalPrompt: string;
  selected: SelectedMediaItem[];
  understanding?: MediaUnderstandingReport | null;
  productionCategoryId?: string;
  productionTypeName?: string;
  creationMode?: string;
  visualStyle?: string;
  targetAudience?: string;
  platformHint?: string;
  durationSeconds?: number;
  aspectRatio?: string;
  referencePacks?: ProductionReferencePacks | null;
  modelCapabilities?: {
    providerId?: string | null;
    modes?: string[];
    maxDurationSeconds?: number;
    resolutions?: string[];
    supportsNegativePrompt?: boolean;
  };
  sceneCount?: number;
  /** Prefer local Ollama when AI_TEXT_PROVIDER=ollama is configured; never use paid cloud. */
  preferLocalTextProvider?: boolean;
  environment?: NodeJS.ProcessEnv | Record<string, string | undefined>;
};

export type PromptEnhancementResult = {
  version: PromptVersionRecord;
  textProviderStatus: {
    configured: boolean;
    providerId: string | null;
    label: string | null;
    message: string;
  };
  usedAiTextProvider: boolean;
};

/**
 * Structured prompt drafting + optional local Ollama polish.
 * Development-demo text provider is never treated as AI.
 * Paid cloud text providers are never activated here.
 */
export async function enhanceProductionPrompt(input: PromptEnhancementInput): Promise<PromptEnhancementResult> {
  const draft = buildStructuredPromptDraft(input);
  const env = input.environment || process.env;
  const resolution = resolveTextProvider(env as NodeJS.ProcessEnv);
  const textProviderStatus = {
    configured: resolution.status.configured,
    providerId: resolution.status.providerId,
    label: resolution.status.label,
    message: resolution.status.message,
  };

  if (!input.preferLocalTextProvider) {
    return { version: draft, textProviderStatus, usedAiTextProvider: false };
  }

  if (!resolution.provider || resolution.provider.mode !== "local") {
    return {
      version: {
        ...draft,
        honestyNotice: `${draft.honestyNotice} Local AI text provider unavailable — ${resolution.status.message}`,
      },
      textProviderStatus,
      usedAiTextProvider: false,
    };
  }

  try {
    const polished = await resolution.provider.generate({
      title: "Video prompt enhancement",
      contentType: "Video production prompt pack",
      language: "English",
      tone: "Professional cinematic",
      platform: input.platformHint || "Video Studio",
      brief: [
        "Rewrite and expand the following video production prompt pack.",
        "Keep all subjects, media roles, duration, aspect ratio, and engine limits.",
        "Return plain text sections titled: PROFESSIONAL, CINEMATIC, MAXIMUM_QUALITY, NEGATIVE, CAMERA, LIGHTING, SUBJECT, MOTION, AUDIO.",
        `Original idea: ${draft.originalPrompt}`,
        `Professional draft: ${draft.improvedProfessional}`,
        `Cinematic draft: ${draft.cinematic}`,
        `Maximum quality draft: ${draft.maximumQuality}`,
        `Negative: ${draft.negativePrompt || "(unsupported)"}`,
        `Camera: ${draft.cameraInstructions}`,
        `Lighting: ${draft.lightingComposition}`,
        `Subject: ${draft.subjectConsistency}`,
        `Motion: ${draft.motionInstructions}`,
        `Audio: ${draft.audioNarrationSuggestions}`,
      ].join("\n"),
    });
    const sections = parseOllamaPromptSections(polished.text, draft);
    const version: PromptVersionRecord = {
      ...draft,
      id: randomUUID(),
      label: "Local Ollama draft",
      enhancementSource: "local-ollama",
      honestyNotice: `Polished by local Ollama (${resolution.provider.label}). Review before any generation spend.`,
      improvedProfessional: sections.professional,
      cinematic: sections.cinematic,
      maximumQuality: sections.maximumQuality,
      negativePrompt: draft.negativePrompt ? sections.negative : "",
      cameraInstructions: sections.camera,
      lightingComposition: sections.lighting,
      subjectConsistency: sections.subject,
      motionInstructions: sections.motion,
      audioNarrationSuggestions: sections.audio,
    };
    return { version, textProviderStatus, usedAiTextProvider: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Local text provider failed.";
    return {
      version: {
        ...draft,
        honestyNotice: `${draft.honestyNotice} Local Ollama polish failed (${message}); structured template draft retained.`,
      },
      textProviderStatus: { ...textProviderStatus, message },
      usedAiTextProvider: false,
    };
  }
}

/** Synchronous structured template path used by fixtures and as the no-cost default. */
export function buildStructuredPromptDraft(input: PromptEnhancementInput): PromptVersionRecord {
  const original = (input.originalPrompt || "").trim();
  if (original.length < 8) throw new Error("Enter an original idea or prompt (at least a short sentence) before enhancing.");
  if (original.length > 6000) throw new Error("Keep the original prompt under 6000 characters.");

  const category = input.productionCategoryId ? getVideoProductionCategory(input.productionCategoryId) : null;
  const categoryName = input.productionTypeName || category?.name || "Custom video production";
  const audience = (input.targetAudience || "general audience").trim().slice(0, 200);
  const aspect = input.aspectRatio || "16:9";
  const duration = Math.max(5, Math.min(1800, input.durationSeconds || 30));
  const consistency = buildConsistencyConstraints(input.referencePacks);
  const subjects = [
    ...consistency.subjectLocks,
    ...consistency.productLocks,
    ...consistency.presenterLocks,
    ...collectSubjects(input),
  ];
  const subjectLine = subjects.length ? subjects.join("; ") : "primary subject from the brief";
  const mediaRoles = input.selected.map((item) => item.role).join(", ") || "none selected";
  const style = (input.visualStyle || "").trim().slice(0, 120);
  const mode = (input.creationMode || "").trim().slice(0, 80);
  const platform = (input.platformHint || "").trim().slice(0, 120);
  const engineNote = input.modelCapabilities?.providerId
    ? `Prefer engine ${input.modelCapabilities.providerId} within verified limits (max ${input.modelCapabilities.maxDurationSeconds ?? "?"}s, modes ${(input.modelCapabilities.modes || []).join("/") || "unknown"}).`
    : "No approved generative engine is live — keep prompts ready for conventional assembly or future approved inference.";

  const improvedProfessional = [
    `Professional ${categoryName.toLowerCase()} for ${audience}.`,
    platform ? `Platform: ${platform}.` : "",
    mode ? `Video mode: ${mode}.` : "",
    style ? `Visual style: ${style}.` : "",
    `Core idea: ${original}`,
    `Keep identifiable subjects (${subjectLine}) consistent across shots.`,
    consistency.hasPacks ? consistency.continuityPromptBlock.replace(/\n/g, " ") : "",
    `Aspect ${aspect}, target runtime ~${duration}s, purposeful motion throughout (no static masquerade).`,
    `Selected media roles: ${mediaRoles}.`,
    engineNote,
  ].filter(Boolean).join(" ");

  const cinematic = [
    `Cinematic ${categoryName.toLowerCase()}: ${original}`,
    style ? `Style lock: ${style}.` : "",
    `Motivated camera, coherent lighting, continuous action, subject identity locked (${subjectLine}).`,
    `Composition for ${aspect}; rich texture; natural motion; avoid flicker, morphing, and scene collapse.`,
  ].filter(Boolean).join(" ");

  const maximumQuality = [
    `Maximum-quality ${categoryName.toLowerCase()} brief: ${original}`,
    `Ultra-clear subject identity (${subjectLine}), sharp detail, stable temporal consistency, natural camera grammar.`,
    `Prefer the highest verified native generation resolution of the selected engine; do not imply native 4K if the model outputs lower.`,
    `Meaningful movement across ≥80% of each scene; lighting and composition intentional.`,
  ].join(" ");

  const supportsNegative = input.modelCapabilities?.supportsNegativePrompt !== false;
  const negativePrompt = supportsNegative
    ? [
        "blurry, low-res, watermark, text artifacts, morphing faces, identity drift, flicker, jitter, static still framed as video, distorted hands, logo warping",
        consistency.negativePromptAdditions,
      ].filter(Boolean).join(", ")
    : "";

  const sceneCount = Math.min(12, Math.max(1, input.sceneCount || 4));
  const scenePrompts = Array.from({ length: sceneCount }, (_, index) => ({
    sceneIndex: index,
    prompt: [
      `Scene ${index + 1} of ${sceneCount} (${categoryName}): continue "${original.slice(0, 160)}"`,
      `Feature ${subjectLine}.`,
      index === 0 ? "Establish subject and environment with clear motion." : index === sceneCount - 1 ? "Resolve with a clean ending hold and optional CTA-safe framing." : "Develop the beat with continuous action and subject consistency.",
    ].join(" "),
  }));

  const source: PromptEnhancementSource = "structured-template";
  return {
    id: randomUUID(),
    label: "Structured draft",
    createdAt: new Date().toISOString(),
    enhancementSource: source,
    honestyNotice: consistency.hasPacks
      ? `Structured template draft — not AI-generated. ${consistency.honesty} Edit before any generation spend.`
      : "Structured template draft — not AI-generated. Edit before any generation spend.",
    originalPrompt: original,
    improvedProfessional,
    cinematic,
    maximumQuality,
    negativePrompt,
    cameraInstructions: aspect === "9:16"
      ? "Prefer gentle push-in or parallax; keep faces/products in upper third; avoid extreme Dutch angles unless briefed."
      : "Prefer motivated push-in, track, or static-with-subject-motion; maintain horizon; avoid random warps.",
    lightingComposition: "Keep lighting direction consistent across scenes; expose for subject; protect brand colors/logo contrast.",
    subjectConsistency: consistency.hasPacks
      ? `${consistency.continuityPromptBlock} Reuse media-kit and pack asset references.`
      : `Lock identity for: ${subjectLine}. Reuse the same character/product references assigned in the media kit.`,
    motionInstructions: "Require visible, purposeful motion for most of each clip; reject near-static outputs during quality review.",
    audioNarrationSuggestions: category?.id === "podcasts-conversations" || category?.id === "interviews-presenters"
      ? "Plan clear dialogue or presenter VO; captions recommended; do not invent ASR transcripts."
      : "Optional VO matching the scene narration; duck music under speech; keep CTA audio clear on ads.",
    scenePrompts,
  };
}

/** @deprecated Prefer enhanceProductionPrompt / buildStructuredPromptDraft — kept for older fixture imports. */
export function enhanceProductionPromptSync(input: PromptEnhancementInput): PromptVersionRecord {
  return buildStructuredPromptDraft(input);
}

function collectSubjects(input: PromptEnhancementInput) {
  const fromUnderstanding = (input.understanding?.items || []).flatMap((item) => item.mainSubjects);
  const fromManual = input.selected.map((item) => item.manualDescription || "").filter(Boolean);
  return [...new Set([...fromUnderstanding, ...fromManual].map((value) => value.trim()).filter(Boolean))].slice(0, 8);
}

function parseOllamaPromptSections(text: string, fallback: PromptVersionRecord) {
  const grab = (name: string, defaultValue: string) => {
    const match = text.match(new RegExp(`${name}\\s*[:\\-]?\\s*([\\s\\S]*?)(?=\\n\\s*(?:PROFESSIONAL|CINEMATIC|MAXIMUM_QUALITY|NEGATIVE|CAMERA|LIGHTING|SUBJECT|MOTION|AUDIO)\\b|$)`, "i"));
    const value = match?.[1]?.trim();
    return value && value.length > 8 ? value.slice(0, 4000) : defaultValue;
  };
  return {
    professional: grab("PROFESSIONAL", fallback.improvedProfessional),
    cinematic: grab("CINEMATIC", fallback.cinematic),
    maximumQuality: grab("MAXIMUM_QUALITY", fallback.maximumQuality),
    negative: grab("NEGATIVE", fallback.negativePrompt),
    camera: grab("CAMERA", fallback.cameraInstructions),
    lighting: grab("LIGHTING", fallback.lightingComposition),
    subject: grab("SUBJECT", fallback.subjectConsistency),
    motion: grab("MOTION", fallback.motionInstructions),
    audio: grab("AUDIO", fallback.audioNarrationSuggestions),
  };
}

export function listPromptVersionLabels(versions: PromptVersionRecord[]) {
  return versions.map((version) => ({ id: version.id, label: version.label, createdAt: version.createdAt, enhancementSource: version.enhancementSource }));
}
