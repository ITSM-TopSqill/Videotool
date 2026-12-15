import { getVideoModeCapabilities, type VideoCreationMode } from "@/features/ai-video/modes";
import type { VideoProjectInput } from "./service";

const imageModes = new Set<VideoCreationMode>(["image-to-video", "product-image-marketing-video", "image-sequence-to-video", "presentation-to-video"]);
const videoModes = new Set<VideoCreationMode>(["video-to-video", "clip-to-video", "video-enhancement", "long-video-repurposing"]);

export function describeLocalModeReadiness(creationMode: VideoCreationMode, localRendererConfigured: boolean) {
  return getVideoModeCapabilities(localRendererConfigured).find((mode) => mode.id === creationMode);
}

/** Ensures a saved project can enter the conventional FFmpeg queue without pretending AI work is available. */
export function assertVideoProjectReadyForLocalRender(project: VideoProjectInput) {
  const mode = describeLocalModeReadiness(project.creationMode, true);
  if (!mode || mode.localStatus === "Not implemented") {
    throw new Error(`"${project.creationMode}" does not yet have a conventional local assembly path. Choose an available mode or finish the required import/trim steps first.`);
  }
  if (!project.scenes.length) throw new Error("Add at least one storyboard scene before requesting a local render.");
  for (const [index, scene] of project.scenes.entries()) {
    if (!scene.assetReference.trim()) {
      throw new Error(`Scene ${index + 1} needs an uploaded image or video clip before a conventional render can start.`);
    }
    if (scene.sourceEndSeconds !== null && scene.sourceEndSeconds <= scene.sourceStartSeconds) {
      throw new Error(`Scene ${index + 1} clip end must be later than its clip start.`);
    }
    if (scene.captionCues.some((cue) => cue.endSeconds <= cue.startSeconds)) {
      throw new Error(`Scene ${index + 1} has a caption cue whose end time must be later than its start.`);
    }
  }
  return mode;
}

export function expectedSceneMediaKind(creationMode: VideoCreationMode): "image" | "video" | "either" {
  if (imageModes.has(creationMode)) return "image";
  if (videoModes.has(creationMode)) return "video";
  return "either";
}
