export const VIDEO_CREATION_MODES = [
  {
    id: "text-to-video",
    name: "Text-to-Video",
    aiWork: "AI-generated motion is unavailable until an approved generative backend is configured. Optional adapters exist but are not required.",
    localWork: "Prepare conventional text-card scenes from brief/script, edit storyboard, then assemble a real MP4 with FFmpeg. Not AI generation.",
  },
  {
    id: "image-to-video",
    name: "Image-to-Video",
    aiWork: "AI motion from stills needs an approved generative backend. Adapters exist but are gated; never confuse Ken Burns with AI.",
    localWork: "Select image(s), set prompt/motion/camera, prepare still scenes, then export a real MP4. Conventional still assembly only until AI is approved.",
  },
  {
    id: "video-to-video",
    name: "Video-to-Video",
    aiWork: "AI restyling remains gated behind approved adapters.",
    localWork: "Select a clip, set trim/prompt notes, prepare a reframe storyboard, then export conventionally.",
  },
  {
    id: "clip-to-video",
    name: "Clip-to-Video",
    aiWork: "AI scene generation is unavailable until approved.",
    localWork: "Arrange uploaded clips/images into timed scenes with optional source audio, then export.",
  },
  {
    id: "video-enhancement",
    name: "Existing video enhancement and transformation",
    aiWork: "AI restoration/denoising needs an approved generative backend.",
    localWork: "Use Video-to-Video conventional reframe/caption/brand path on an existing clip for now.",
  },
  {
    id: "long-video-repurposing",
    name: "Long-video-to-short-reels repurposing",
    aiWork: "Automatic ASR-based highlight discovery and reframing are unavailable until an approved transcription provider is configured.",
    localWork: "Manual highlight ranges, or optional pasted-transcript heuristic scoring (keyword/structure only — not ASR and not automatic AI discovery), then conventional short-scene assembly.",
  },
  {
    id: "presentation-to-video",
    name: "Presentation-to-Video",
    aiWork: "AI narration and generated scene motion are unavailable.",
    localWork: "Import embedded PNG/JPEG/WebP images from a PPTX into timed still scenes, then assemble conventionally with titles, captions, and branding.",
  },
  {
    id: "product-image-marketing-video",
    name: "Product-image-to-Marketing-Video",
    aiWork: "Product image animation and generated scenes are unavailable.",
    localWork: "Supplied product images can be assembled as still scenes with titles and branding.",
  },
  {
    id: "image-sequence-to-video",
    name: "Image Sequence-to-Video",
    aiWork: "AI-generated motion between images is unavailable.",
    localWork: "Select ordered workspace stills, build timed scenes, then export a real MP4. No AI motion between frames.",
  },
] as const;

export type VideoCreationMode = typeof VIDEO_CREATION_MODES[number]["id"];

export function getVideoModeCapabilities(
  localRendererConfigured: boolean,
  options?: { generativeModesReady?: ReadonlySet<string> },
) {
  const generativeReady = options?.generativeModesReady;
  return VIDEO_CREATION_MODES.map((mode) => {
    const modeKey = mode.id.replaceAll("-", "_").toUpperCase();
    const aiReady = Boolean(generativeReady?.has(modeKey) || generativeReady?.has(mode.id));
    return {
      ...mode,
      localStatus: mode.localWork.startsWith("Not implemented")
        ? "Not implemented"
        : localRendererConfigured
          ? "Available as conventional media assembly"
          : "Requires a verified local FFmpeg renderer",
      aiAvailable: aiReady,
      aiStatus: aiReady
        ? "Generative adapter configured and approved for this mode"
        : mode.aiWork,
    };
  });
}
