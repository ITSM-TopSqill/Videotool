/**
 * Curated Video Studio catalogs (avatars + voice presets).
 * Metadata only — TTS / lip-sync stay gated. Assign real workspace assets when the user uploads.
 */

export type AvatarCatalogEntry = {
  id: string;
  name: string;
  role: string;
  style: string;
  look: string;
  /** Suggested presenter notes stored on the project when selected. */
  notes: string;
};

export type VoiceCatalogEntry = {
  id: string;
  name: string;
  gender: "female" | "male" | "none";
  language: string;
  style: string;
  /** Honest capability: recorded mix works; synthesis does not until approved. */
  synthesis: "unavailable";
  notes: string;
};

export const AVATAR_CATALOG: AvatarCatalogEntry[] = [
  {
    id: "avatar-aria",
    name: "Aria",
    role: "Presenter",
    style: "Warm studio",
    look: "Professional, medium close-up",
    notes: "Friendly on-camera presenter for product and explainers. Conventional still/PiP until lip-sync is approved.",
  },
  {
    id: "avatar-noah",
    name: "Noah",
    role: "Host",
    style: "Documentary",
    look: "Neutral lighting, shoulder-up",
    notes: "Calm host for interviews and long-form chapters. Attach a portrait from Images library for PiP.",
  },
  {
    id: "avatar-mira",
    name: "Mira",
    role: "Educator",
    style: "Clean minimal",
    look: "Bright soft key, eye-level",
    notes: "Clear educator presence for tutorials. Lip-sync AI remains unavailable.",
  },
  {
    id: "avatar-kai",
    name: "Kai",
    role: "Brand talent",
    style: "Energetic social",
    look: "Vertical framing friendly",
    notes: "Short-form brand talent look. Use with recorded voiceover from Voices library.",
  },
  {
    id: "avatar-custom",
    name: "Custom likeness",
    role: "User upload",
    style: "Your brand",
    look: "Upload required",
    notes: "Requires a workspace portrait and likeness consent before any presenter/AI job.",
  },
];

export const VOICE_CATALOG: VoiceCatalogEntry[] = [
  {
    id: "voice-warm-en-in",
    name: "Warm conversational",
    gender: "female",
    language: "Indian English",
    style: "Warm and conversational",
    synthesis: "unavailable",
    notes: "Preset for delivery notes. Assign a recorded voice clip for real audio in the export.",
  },
  {
    id: "voice-clear-en-us",
    name: "Clear narrator",
    gender: "male",
    language: "English (US)",
    style: "Clear and authoritative",
    synthesis: "unavailable",
    notes: "Corporate narrator preference. TTS is gated — upload speech audio to mix.",
  },
  {
    id: "voice-soft-en-uk",
    name: "Soft documentary",
    gender: "female",
    language: "English (UK)",
    style: "Soft documentary",
    synthesis: "unavailable",
    notes: "Documentary tone preset. Pair with uploaded VO under Voices.",
  },
  {
    id: "voice-energetic",
    name: "Energetic social",
    gender: "none",
    language: "English (US)",
    style: "Energetic and upbeat",
    synthesis: "unavailable",
    notes: "Social/reels energy. Use recorded clips; synthesis unavailable.",
  },
];

export type CreateHubMode = "text" | "script" | "images" | "video" | "more";

export const CREATE_HUB_MODES: Array<{ id: CreateHubMode; label: string; hint: string; creationMode?: string }> = [
  { id: "text", label: "Text to Video", hint: "Brief → professional text-card scenes", creationMode: "text-to-video" },
  { id: "script", label: "Script to Video", hint: "Full script → timed storyboard", creationMode: "text-to-video" },
  { id: "images", label: "Images to Video", hint: "Stills from Image library → scenes", creationMode: "image-to-video" },
  { id: "video", label: "Video to Video", hint: "Source clip → reframe / transform", creationMode: "video-to-video" },
  { id: "more", label: "More", hint: "Clips, PPTX, product, sequence, shorts" },
];

export function libraryTagForMime(mimeType: string): "image" | "video" | "voice" | "other" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "voice";
  return "other";
}

export function isAvatarTagged(asset: { mimeType: string; tags?: string[]; category?: string }): boolean {
  if (!asset.mimeType.startsWith("image/")) return false;
  const tags = (asset.tags || []).map((tag) => tag.toLowerCase());
  return tags.includes("avatar") || tags.includes("presenter") || tags.includes("portrait") || asset.category === "avatar";
}
