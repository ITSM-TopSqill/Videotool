import { inspectPptxSlideImport } from "@/features/assets/office-archive-validation";
import { saveVideoAsset, getVideoAssetContent } from "@/features/video-studio/media-assets";
import type { VideoScene } from "@/features/video-studio/service";

export async function importPresentationAssetAsScenes(
  userId: string,
  organizationId: string,
  workspaceId: string,
  presentationAssetId: string,
  options: { secondsPerSlide?: number; projectId?: string } = {},
) {
  const secondsPerSlide = Math.max(2, Math.min(60, Math.floor(options.secondsPerSlide ?? 5)));
  const source = await getVideoAssetContent(userId, organizationId, workspaceId, presentationAssetId);
  if (source.asset.mimeType !== "application/vnd.openxmlformats-officedocument.presentationml.presentation") {
    throw new Error("Choose a PPTX presentation from this workspace library.");
  }
  const report = inspectPptxSlideImport(source.bytes);
  const scenes: VideoScene[] = [];
  for (const slide of report.slides) {
    const uploaded = await saveVideoAsset(userId, organizationId, workspaceId, {
      bytes: slide.bytes,
      originalName: `slide-${slide.slideNumber}-${slide.fileName}`,
      description: `Imported from presentation ${source.asset.originalName}`,
      tags: ["presentation-import", `slide-${slide.slideNumber}`],
      ...(options.projectId ? { projectId: options.projectId } : {}),
    });
    scenes.push({
      title: slide.title.slice(0, 120),
      durationSeconds: secondsPerSlide,
      narration: slide.narration,
      visualDirection: `Imported slide ${slide.slideNumber} still from ${source.asset.originalName}.`,
      presenterMode: "none",
      assetReference: uploaded.id,
      voiceoverAssetReference: "",
      sourceAudioEnabled: false,
      sourceAudioVolume: 0.75,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: [],
      transition: "fade",
    });
  }
  return {
    creationMode: "presentation-to-video" as const,
    scenes,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    sourceAssetId: presentationAssetId,
    importReport: {
      message: report.message,
      slideCount: report.slideCount,
      importedCount: report.importedCount,
      skippedSlides: report.skippedSlides,
    },
  };
}
