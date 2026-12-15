/**
 * Category workflow specifications for the shared Video Production Engine.
 * One engine · nine specialized workflows — not nine apps.
 * Status is honest: planner/UI ≠ Verified Working ≠ Quality Verified.
 */

import type { VideoCreationMode } from "@/features/ai-video/modes";
import type { VideoProductionCategoryId } from "./production-categories";
import { VIDEO_PRODUCTION_CATEGORIES } from "./production-categories";

export type CategoryImplementationStatus =
  | "not_started"
  | "in_development"
  | "implemented_unverified"
  | "verified_working"
  | "quality_verified"
  | "blocked_external"
  | "deferred";

export type CapabilityDomain =
  | "text-to-video"
  | "image-to-video"
  | "video-to-video"
  | "animation"
  | "avatar"
  | "talking-head"
  | "tts"
  | "asr"
  | "lip-sync"
  | "dubbing"
  | "translation"
  | "video-enhancement"
  | "highlight-detection"
  | "research-analysis"
  | "ffmpeg-conventional";

export type CategoryWorkflowSpec = {
  categoryId: VideoProductionCategoryId;
  name: string;
  briefRequirements: string[];
  scriptStructure: string[];
  storyboardStructure: string[];
  sceneTypes: string[];
  visualRequirements: string[];
  audioRequirements: string[];
  allowedModes: readonly VideoCreationMode[];
  requiredCapabilityDomains: CapabilityDomain[];
  optionalCapabilityDomains: CapabilityDomain[];
  /** Domains that must never be silently satisfied by Wan photoreal alone. */
  forbiddenSubstitutions: CapabilityDomain[];
  editingWorkflow: string[];
  exportRequirements: string[];
  acceptanceCriteria: string[];
  referenceKinds: Array<"character" | "presenter" | "voice" | "brand" | "product" | "speaker" | "screen-capture" | "research-source">;
  implementationStatus: CategoryImplementationStatus;
  blockedReason?: string;
  honestyNotes: string[];
};

const SHARED_EDITING = [
  "Review editable brief and script",
  "Adjust storyboard scene order and durations",
  "Assign media kit references per scene",
  "Preview on professional timeline (scene-based)",
  "Export via FFmpeg when ready",
];

export const CATEGORY_WORKFLOWS: CategoryWorkflowSpec[] = [
  {
    categoryId: "cinematic-movie",
    name: "Movies and Cinematic Films",
    briefRequirements: ["Logline / premise", "Tone and genre", "Target duration", "Aspect ratio", "Character list", "Continuity notes"],
    scriptStructure: ["Opening establish", "Conflict beats", "Turning point", "Resolution / sting", "Optional trailer cutdown"],
    storyboardStructure: ["Multi-scene narrative beats", "Camera + lighting notes per scene", "Soundtrack / score cues"],
    sceneTypes: ["establish", "character", "action", "transition", "sting", "trailer-cut"],
    visualRequirements: ["Cinematic composition", "Lighting continuity", "Character identity continuity", "Camera instructions"],
    audioRequirements: ["Optional narration", "Soundtrack planning", "Diegetic ambience notes"],
    allowedModes: ["text-to-video", "image-to-video", "clip-to-video", "video-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["text-to-video", "image-to-video", "video-to-video", "tts"],
    forbiddenSubstitutions: ["animation", "avatar", "lip-sync"],
    editingWorkflow: [...SHARED_EDITING, "Regenerate individual scenes when generative path approved", "Enforce project-level continuity checklist"],
    exportRequirements: ["16:9 or 9:16 masters", "Scene-accurate duration (±10%)", "H.264 MP4"],
    acceptanceCriteria: [
      "Multi-scene plan produces ≥3 editable scenes",
      "Character names persist across scenes",
      "Conventional export assembles storyboard order",
      "Generative clips (if any) use routed T2V/I2V adapters only",
    ],
    referenceKinds: ["character", "brand", "voice"],
    implementationStatus: "in_development",
    honestyNotes: ["Wan TI2V-5B may cover short cinematic clips only — not full feature pipeline."],
  },
  {
    categoryId: "animation-cartoons",
    name: "Animation and Cartoons",
    briefRequirements: ["Style (2D/3D/motion graphics)", "Character sheet refs", "Episode or explainer goal", "Expression/pose plan"],
    scriptStructure: ["Style lock", "Action beat", "Reaction/dialogue", "Tag ending"],
    storyboardStructure: ["Character continuity frames", "Pose/expression keys", "Optional lip-sync slots"],
    sceneTypes: ["style-lock", "action", "reaction", "dialogue", "tag"],
    visualRequirements: ["Reusable character references", "Silhouette readability", "Style consistency"],
    audioRequirements: ["Character VO slots", "Optional music sting"],
    allowedModes: ["image-sequence-to-video", "image-to-video", "text-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["animation", "image-to-video", "tts", "lip-sync"],
    forbiddenSubstitutions: ["animation"],
    editingWorkflow: [...SHARED_EDITING, "Lock character sheets before generative attempts"],
    exportRequirements: ["Style-consistent frames", "Hold end card"],
    acceptanceCriteria: [
      "Character sheet references attached when characters declared",
      "Plan never claims Wan photoreal equals dedicated animation",
      "Image-sequence conventional path works without animation adapter",
    ],
    referenceKinds: ["character", "voice"],
    implementationStatus: "deferred",
    blockedReason: "Explicitly deferred from eight-category professional completion; dedicated animation adapter not configured",
    honestyNotes: [
      "DEFERRED — do not prioritize for professional acceptance.",
      "Ordinary video generation is not a dedicated animation pipeline.",
      "Code and templates preserved; not deleted.",
    ],
  },
  {
    categoryId: "podcasts-conversations",
    name: "Podcasts and Conversations",
    briefRequirements: ["Format (solo/duo/panel)", "Speaker profiles", "Audio source plan", "Clip vs full episode"],
    scriptStructure: ["Cold open", "Host A", "Host B / guest", "Highlight", "Outro"],
    storyboardStructure: ["Speaker assignment per beat", "A/B cam plan", "Caption-ready highlight"],
    sceneTypes: ["cold-open", "speaker-a", "speaker-b", "panel", "highlight", "outro"],
    visualRequirements: ["Speaker identity framing", "Lower-thirds", "Optional waveform"],
    audioRequirements: ["Uploaded conversation audio", "Optional ASR transcript", "Voice sync notes"],
    allowedModes: ["clip-to-video", "long-video-repurposing", "video-enhancement"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["asr", "tts", "highlight-detection", "avatar"],
    forbiddenSubstitutions: ["text-to-video"],
    editingWorkflow: [...SHARED_EDITING, "Assign speakers to scenes", "Extract highlight clips"],
    exportRequirements: ["Horizontal master + optional vertical highlight", "Captions when transcript available"],
    acceptanceCriteria: [
      "Speaker profiles required for multi-speaker plans",
      "ASR features blocked honestly when unapproved",
      "Clip assembly does not invent missing audio",
    ],
    referenceKinds: ["speaker", "voice", "brand"],
    implementationStatus: "in_development",
    blockedReason: "ASR/TTS live paths gated on provider approval",
    honestyNotes: ["Multi-cam auto and diarization are not claimed without adapters."],
  },
  {
    categoryId: "interviews-presenters",
    name: "Interviews and Presenters",
    briefRequirements: ["Presenter vs interview mode", "Consent for likeness/voice if replication", "Key messages", "CTA"],
    scriptStructure: ["Intro", "Key message 1", "Key message 2", "Close/CTA"],
    storyboardStructure: ["Talking-head framing", "B-roll placeholders", "Consent checklist"],
    sceneTypes: ["intro", "message", "b-roll", "cta"],
    visualRequirements: ["Stable presenter identity", "Optional avatar path clearly labeled"],
    audioRequirements: ["Script VO", "Optional TTS", "Optional lip-sync"],
    allowedModes: ["presentation-to-video", "clip-to-video", "text-to-video", "image-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["tts", "avatar", "lip-sync", "talking-head"],
    forbiddenSubstitutions: ["avatar", "lip-sync"],
    editingWorkflow: [...SHARED_EDITING, "Separate presenter creation from scene assembly", "Record consent flags before likeness replication"],
    exportRequirements: ["16:9 training/executive masters", "Optional 9:16 cuts"],
    acceptanceCriteria: [
      "Avatar/lip-sync capabilities exposed as distinct domains",
      "Consent required before voice/likeness replication jobs",
      "Unapproved presenter adapters return blocked, not fake progress",
    ],
    referenceKinds: ["presenter", "voice", "brand"],
    implementationStatus: "in_development",
    blockedReason: "Avatar/lip-sync/TTS require approval and adapters",
    honestyNotes: ["Presenter creation, avatar, portrait animation, lip-sync, and TTS are separate capabilities."],
  },
  {
    categoryId: "product-project-demos",
    name: "Product and Project Demonstrations",
    briefRequirements: ["Product/project name", "Step list", "Screen or product assets", "Narration plan"],
    scriptStructure: ["Problem", "Step 1..N", "Result", "CTA"],
    storyboardStructure: ["Step-based beats", "Annotation/cursor emphasis notes", "UI clarity checks"],
    sceneTypes: ["problem", "step", "result", "cta"],
    visualRequirements: ["Readable UI/product", "Cursor emphasis notes", "No invented browser automation"],
    audioRequirements: ["Narration script", "Optional TTS"],
    allowedModes: ["clip-to-video", "product-image-marketing-video", "presentation-to-video", "image-sequence-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["tts", "image-to-video"],
    forbiddenSubstitutions: ["animation"],
    editingWorkflow: [...SHARED_EDITING, "Sequence uploaded screen captures", "Add narration cards / annotations"],
    exportRequirements: ["Tutorial-length assembly", "Readable text at target resolution"],
    acceptanceCriteria: [
      "Screen captures must be user-uploaded assets",
      "Engine never claims automated browser recording exists",
      "Step storyboard maps 1:1 to scenes",
    ],
    referenceKinds: ["product", "screen-capture", "brand", "voice"],
    implementationStatus: "in_development",
    honestyNotes: ["Screen-recording ingestion = upload of captures; no fabricated automation."],
  },
  {
    categoryId: "marketing-advertising",
    name: "Marketing and Advertising",
    briefRequirements: ["Campaign objective", "Audience", "Hook", "Offer/CTA", "Brand + product refs", "Platform targets"],
    scriptStructure: ["Hook 0–3s", "Benefit", "Proof", "CTA end card"],
    storyboardStructure: ["Variant A/B hooks", "Platform-safe crops", "Brand lockup"],
    sceneTypes: ["hook", "benefit", "proof", "cta"],
    visualRequirements: ["Product identity", "Brand colors/logo", "Platform framing"],
    audioRequirements: ["VO or music bed notes", "Optional TTS"],
    allowedModes: ["product-image-marketing-video", "text-to-video", "image-to-video", "long-video-repurposing"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["text-to-video", "image-to-video", "tts"],
    forbiddenSubstitutions: ["animation"],
    editingWorkflow: [...SHARED_EDITING, "Generate multiple creative variants from same brief", "Export per platform preset"],
    exportRequirements: ["9:16 / 1:1 / 16:9 / 4:5 packs as selected", "CTA readable on mobile"],
    acceptanceCriteria: [
      "Campaign brief fields required before generative spend",
      "CTA present in final storyboard beat",
      "Brand assets referenced when branding enabled",
    ],
    referenceKinds: ["product", "brand", "voice"],
    implementationStatus: "in_development",
    honestyNotes: ["Ad quality not verified from short Wan pilots alone."],
  },
  {
    categoryId: "documentary-educational",
    name: "Documentary and Educational",
    briefRequirements: ["Thesis / learning objective", "Audience level", "Source list", "Chapter outline"],
    scriptStructure: ["Thesis", "Evidence A", "Evidence B", "Synthesis"],
    storyboardStructure: ["Chapters", "Source attribution notes", "Visual explanation beats"],
    sceneTypes: ["thesis", "evidence", "counterpoint", "synthesis", "quiz-optional"],
    visualRequirements: ["Readable educational graphics", "Archival/B-roll placeholders"],
    audioRequirements: ["Narration", "Optional captions via ASR"],
    allowedModes: ["text-to-video", "clip-to-video", "presentation-to-video", "image-sequence-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["research-analysis", "tts", "asr", "text-to-video"],
    forbiddenSubstitutions: ["research-analysis"],
    editingWorkflow: [...SHARED_EDITING, "Link research claims to scenes", "Label unverified generated claims"],
    exportRequirements: ["Chapter markers in plan", "Attribution retained in research notes"],
    acceptanceCriteria: [
      "Unverified claims never labeled as researched fact",
      "Each evidence beat can link a source or explicit 'unverified' flag",
      "Lesson structure present for educational subtypes",
    ],
    referenceKinds: ["research-source", "voice", "brand"],
    implementationStatus: "in_development",
    honestyNotes: ["No automated fact-check provider; manual claim tracking only."],
  },
  {
    categoryId: "social-creator",
    name: "Social and Creator Videos",
    briefRequirements: ["Platform", "Hook", "Format (vertical/horizontal)", "Creator preset", "CTA"],
    scriptStructure: ["Hook", "Value beat", "Payoff", "Loop/CTA"],
    storyboardStructure: ["Caption plan", "Safe margins", "Optional clip extraction ranges"],
    sceneTypes: ["hook", "value", "payoff", "cta", "story"],
    visualRequirements: ["Platform framing", "Caption-safe area", "Fast-cut friendly"],
    audioRequirements: ["On-cam or VO", "Optional highlight audio"],
    allowedModes: ["long-video-repurposing", "text-to-video", "image-to-video", "clip-to-video"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["highlight-detection", "asr", "text-to-video", "image-to-video"],
    forbiddenSubstitutions: [],
    editingWorkflow: [...SHARED_EDITING, "Apply platform delivery presets", "Extract reusable shorts"],
    exportRequirements: ["Primary 9:16 for Shorts/Reels/TikTok", "Optional 16:9 long-form"],
    acceptanceCriteria: [
      "Hook beat exists in first scene",
      "Aspect ratio matches selected platform preset",
      "Highlight path labeled heuristic vs ASR",
    ],
    referenceKinds: ["brand", "voice", "character"],
    implementationStatus: "in_development",
    honestyNotes: ["Auto highlights require approved ASR; heuristic path is labeled."],
  },
  {
    categoryId: "custom-production",
    name: "Custom Video Production",
    briefRequirements: ["Free-form goal", "Declared modes", "Declared outputs", "Asset list"],
    scriptStructure: ["Setup", "Development", "Climax", "Close"],
    storyboardStructure: ["Flexible beats validated against declared capabilities"],
    sceneTypes: ["setup", "development", "climax", "close", "custom"],
    visualRequirements: ["User-declared style"],
    audioRequirements: ["User-declared audio plan"],
    allowedModes: ["text-to-video", "image-to-video", "clip-to-video", "video-to-video", "presentation-to-video", "product-image-marketing-video", "image-sequence-to-video", "long-video-repurposing", "video-enhancement"],
    requiredCapabilityDomains: ["ffmpeg-conventional"],
    optionalCapabilityDomains: ["text-to-video", "image-to-video", "video-to-video", "tts", "asr"],
    forbiddenSubstitutions: ["animation", "avatar", "lip-sync", "research-analysis"],
    editingWorkflow: [...SHARED_EDITING, "Validate custom requirements before job enqueue"],
    exportRequirements: ["Match user-declared aspect and duration bounds"],
    acceptanceCriteria: [
      "Unsupported requirements rejected with explicit errors",
      "No silent acceptance of animation/avatar/lip-sync without adapters",
      "Plan remains editable before spend",
    ],
    referenceKinds: ["brand", "product", "character", "voice"],
    implementationStatus: "in_development",
    honestyNotes: ["Custom means flexible configuration of the shared engine, not unrestricted fake capabilities."],
  },
];

export function listCategoryWorkflows() {
  return CATEGORY_WORKFLOWS.map((workflow) => ({ ...workflow }));
}

export function getCategoryWorkflow(categoryId: string): CategoryWorkflowSpec | null {
  return CATEGORY_WORKFLOWS.find((workflow) => workflow.categoryId === categoryId) ?? null;
}

export function listActiveCategoryWorkflows() {
  return CATEGORY_WORKFLOWS.filter((workflow) => workflow.implementationStatus !== "deferred").map((workflow) => ({ ...workflow }));
}

export function categoryWorkflowStatusSummary() {
  const counts: Record<CategoryImplementationStatus, number> = {
    not_started: 0,
    in_development: 0,
    implemented_unverified: 0,
    verified_working: 0,
    quality_verified: 0,
    blocked_external: 0,
    deferred: 0,
  };
  for (const workflow of CATEGORY_WORKFLOWS) {
    counts[workflow.implementationStatus] += 1;
  }
  const active = listActiveCategoryWorkflows();
  return {
    total: CATEGORY_WORKFLOWS.length,
    activeCount: active.length,
    expectedCategories: VIDEO_PRODUCTION_CATEGORIES.length,
    counts,
    categories: CATEGORY_WORKFLOWS.map((workflow) => ({
      id: workflow.categoryId,
      name: workflow.name,
      status: workflow.implementationStatus,
      blockedReason: workflow.blockedReason || null,
      allowedModes: [...workflow.allowedModes],
      requiredCapabilityDomains: [...workflow.requiredCapabilityDomains],
    })),
    activeCategories: active.map((workflow) => ({
      id: workflow.categoryId,
      name: workflow.name,
      status: workflow.implementationStatus,
      blockedReason: workflow.blockedReason || null,
      allowedModes: [...workflow.allowedModes],
      requiredCapabilityDomains: [...workflow.requiredCapabilityDomains],
    })),
    note: "Eight categories are active. Animation is DEFERRED. UI/planner existence never implies Verified Working or Quality Verified.",
  };
}
