import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { execFile as execFileCallback } from "node:child_process";
import type { VideoProjectInput } from "./service";
import { getLocalRendererBinaries, getLocalVideoFontFile } from "../ai-video/local-renderer";
import { validateExportDimensions } from "./render-dimensions";
import {
  ffmpegOpacityExpression,
  ffmpegOverlayPositionExpressions,
  ffmpegVolumeExpression,
  overlayCornerToNormalized,
} from "./keyframes";
import { normalizeSceneTransition } from "./timeline-settings";
import {
  planTimelineTransitions,
  sceneStartSecondsOnFinishedTimeline,
} from "./timeline-transitions";
import { getRenderDimensions } from "./render-dimensions";

export { getRenderDimensions } from "./render-dimensions";

const execFile = promisify(execFileCallback);

export type RenderSource = {
  sceneAssetPaths: Array<string | null>;
  /** User-recorded audio, aligned by scene. Null means no recording for that scene. */
  sceneVoiceoverPaths?: Array<string | null>;
  musicPath?: string;
  logoPath?: string;
};
export type RenderResult = { outputPath: string; width: number; height: number; durationSeconds: number; hasMusic: boolean; hasVoiceover: boolean; fileSizeBytes: number };

function escapeFilterPath(value: string) {
  return value.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'").replace(/,/g, "\\,").replace(/\[/g, "\\[").replace(/\]/g, "\\]");
}

function seconds(value: number) { return value.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""); }

export function getBrandOverlayTextColor(hex: string): "white" | "black" {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) return "white";
  const channels = [0, 2, 4].map((index) => Number.parseInt(match[1]!.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  const whiteContrast = 1.05 / (luminance + 0.05);
  const blackContrast = (luminance + 0.05) / 0.05;
  return whiteContrast >= blackContrast ? "white" : "black";
}

function timelineMixer(project: VideoProjectInput) {
  const settings = project.presenterSettings.timelineSettings;
  const muted = new Set(settings?.mutedTracks || []);
  const volumes = settings?.trackVolumes;
  return {
    muteVoiceover: muted.has("voiceover"),
    muteSourceAudio: muted.has("video"),
    muteMusic: muted.has("music"),
    muteCaptions: Boolean(settings?.captionsFollowMute !== false && muted.has("caption")),
    muteOverlay: muted.has("overlay"),
    voiceVolume: Math.max(0, Math.min(1, volumes?.voiceover ?? project.voiceoverSettings.volume)),
    sourceVolumeScale: Math.max(0, Math.min(1, volumes?.video ?? 1)),
    musicVolume: Math.max(0, Math.min(1, volumes?.music ?? project.musicSettings.volume)),
    overlay: settings?.overlay || { startSeconds: 0, endSeconds: 3, position: "bottom-right" as const },
  };
}

/** Builds only conventional mixing for supplied recordings/music; it never creates speech. */
export function buildAudioMixGraph(input: {
  project: VideoProjectInput;
  sceneVoiceoverInputIndexes: Array<number | null>;
  sceneSourceAudioInputIndexes?: Array<number | null>;
  musicInputIndex?: number;
  /** Finished timeline length after xfade overlaps — must match video. */
  finishedDurationSeconds?: number;
  /** Absolute scene start times on the finished timeline (post-xfade). */
  sceneStartSeconds?: number[];
}): { filter: string[]; outputLabel: string | null; hasVoiceover: boolean; hasMusic: boolean; finishedDurationSeconds: number } {
  const { project, sceneVoiceoverInputIndexes } = input;
  if (sceneVoiceoverInputIndexes.length !== project.scenes.length) throw new Error("Audio input mapping must match the saved scene order.");
  const mixer = timelineMixer(project);
  const transitionPlan = planTimelineTransitions(project.scenes);
  const totalDuration = input.finishedDurationSeconds ?? transitionPlan.finishedDurationSeconds;
  const sceneStarts = input.sceneStartSeconds ?? sceneStartSecondsOnFinishedTimeline(project.scenes, transitionPlan);
  const filter: string[] = [];
  const labels: string[] = [];
  let voiceNumber = 0;
  let sourceAudioNumber = 0;
  if (project.voiceoverSettings.enabled && !mixer.muteVoiceover && mixer.voiceVolume > 0) {
    project.scenes.forEach((scene, index) => {
      const inputIndex = sceneVoiceoverInputIndexes[index];
      if (inputIndex === null || inputIndex === undefined) return;
      const label = `voice${voiceNumber++}`;
      const delayMs = Math.round((sceneStarts[index] || 0) * 1000);
      const voiceVolume = mixer.voiceVolume;
      filter.push(`[${inputIndex}:a]atrim=duration=${seconds(scene.durationSeconds)},asetpts=PTS-STARTPTS,volume=${voiceVolume},adelay=${delayMs}:all=1,apad,atrim=duration=${seconds(totalDuration)}[${label}]`);
      labels.push(`[${label}]`);
    });
  }
  if (input.sceneSourceAudioInputIndexes && input.sceneSourceAudioInputIndexes.length !== project.scenes.length) throw new Error("Source-video audio mapping must match the saved scene order.");
  if (!mixer.muteSourceAudio) {
    project.scenes.forEach((scene, index) => {
      const inputIndex = input.sceneSourceAudioInputIndexes?.[index];
      if (scene.sourceAudioEnabled && inputIndex !== null && inputIndex !== undefined) {
        const label = `source${sourceAudioNumber++}`;
        const delayMs = Math.round((sceneStarts[index] || 0) * 1000);
        const volume = Math.max(0, Math.min(1, scene.sourceAudioVolume * mixer.sourceVolumeScale));
        if (volume > 0) {
          filter.push(`[${inputIndex}:a]atrim=duration=${seconds(scene.durationSeconds)},asetpts=PTS-STARTPTS,volume=${volume},adelay=${delayMs}:all=1,apad,atrim=duration=${seconds(totalDuration)}[${label}]`);
          labels.push(`[${label}]`);
        }
      }
    });
  }
  if (input.musicInputIndex !== undefined && !mixer.muteMusic && mixer.musicVolume > 0) {
    const keyframes = project.presenterSettings.timelineSettings?.keyframes || [];
    const volumeExpr = keyframes.some((key) => key.targetId === "music-0" && key.property === "volume")
      ? ffmpegVolumeExpression(keyframes, "music-0", mixer.musicVolume)
      : String(mixer.musicVolume);
    filter.push(`[${input.musicInputIndex}:a]atrim=duration=${seconds(totalDuration)},asetpts=PTS-STARTPTS,volume='${volumeExpr}':eval=frame,apad,atrim=duration=${seconds(totalDuration)}[music]`);
    labels.push("[music]");
  }
  if (!labels.length) return { filter, outputLabel: null, hasVoiceover: false, hasMusic: false, finishedDurationSeconds: totalDuration };
  if (labels.length === 1) {
    return {
      filter,
      outputLabel: labels[0]!.slice(1, -1),
      hasVoiceover: voiceNumber > 0,
      hasMusic: input.musicInputIndex !== undefined && !mixer.muteMusic,
      finishedDurationSeconds: totalDuration,
    };
  }
  filter.push(`${labels.join("")}amix=inputs=${labels.length}:duration=longest:dropout_transition=0:normalize=0,atrim=duration=${seconds(totalDuration)}[aout]`);
  return {
    filter,
    outputLabel: "aout",
    hasVoiceover: voiceNumber > 0,
    hasMusic: input.musicInputIndex !== undefined && !mixer.muteMusic,
    finishedDurationSeconds: totalDuration,
  };
}

function ensureAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error("The video render was cancelled.");
}

async function getComplexFilterFileOption(ffmpeg: string): Promise<"-filter_complex_script" | "-/filter_complex"> {
  const help = await execFile(ffmpeg, ["-hide_banner", "-h", "full"], { timeout: 15000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  const options = `${help.stdout}\n${help.stderr}`;
  return options.includes("filter_complex_script") ? "-filter_complex_script" : "-/filter_complex";
}

async function assertHasAudioStream(ffprobe: string, filePath: string, sceneNumber: number): Promise<void> {
  const result = await execFile(ffprobe, ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", filePath], { timeout: 15000, windowsHide: true });
  if (!result.stdout.trim()) throw new Error(`Scene ${sceneNumber} is set to include source audio, but its video clip has no audio track.`);
}

async function probeMediaDuration(ffprobe: string, filePath: string): Promise<number> {
  const result = await execFile(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath], { timeout: 15000, windowsHide: true });
  const duration = Number(result.stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("A source media file has an unreadable duration.");
  return duration;
}

async function assertClipWindowIsValid(
  ffprobe: string,
  filePath: string,
  startSeconds: number,
  endSeconds: number | null,
  sceneDuration: number,
  shortClipPolicy: "loop" | "freeze" | "error",
  sceneNumber: number,
): Promise<{ availableSeconds: number }> {
  const duration = await probeMediaDuration(ffprobe, filePath);
  if (startSeconds >= duration) throw new Error(`Scene ${sceneNumber} clip start must be earlier than the source video's duration.`);
  if (endSeconds !== null && endSeconds > duration + 0.05) throw new Error(`Scene ${sceneNumber} clip end exceeds the source video's duration.`);
  const availableSeconds = Math.max(0.1, (endSeconds ?? duration) - startSeconds);
  if (shortClipPolicy === "error" && availableSeconds + 0.05 < sceneDuration) {
    throw new Error(`Scene ${sceneNumber} source clip is shorter than the scene duration. Shorten the scene, extend the trim window, or choose loop/freeze.`);
  }
  return { availableSeconds };
}

function runFfmpeg(binary: string, args: string[], totalSeconds: number, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    let stdoutBuffer = "";
    let settled = false;
    const cleanup = () => signal?.removeEventListener("abort", abort);
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error); else resolve();
    };
    const abort = () => child.kill("SIGTERM");
    signal?.addEventListener("abort", abort, { once: true });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split(/\r?\n/); stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("out_time_us=")) {
          const micros = Number(line.slice("out_time_us=".length));
          if (Number.isFinite(micros) && totalSeconds > 0) onProgress?.(Math.min(99, Math.floor(micros / (totalSeconds * 1_000_000) * 100)));
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-12000); });
    child.once("error", (error) => finish(new Error(`FFmpeg could not start: ${error.message}`)));
    child.once("close", (code) => {
      if (signal?.aborted) { finish(new Error("The video render was cancelled.")); return; }
      if (code === 0) finish();
      else finish(new Error(`FFmpeg render failed (${code ?? "no exit code"}). ${stderr.trim().slice(-3000)}`));
    });
  });
}

/** Renders user-supplied source assets only. It never invokes an AI generation provider. */
export async function renderVideoProjectWithFfmpeg(input: {
  project: VideoProjectInput;
  sources: RenderSource;
  outputPath: string;
  ffmpegPath?: string;
  ffprobePath?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<RenderResult> {
  const { project, sources } = input;
  ensureAborted(input.signal);
  if (sources.sceneAssetPaths.length !== project.scenes.length) throw new Error("Each scene must resolve to its saved media reference before rendering.");
  if (sources.sceneAssetPaths.some((asset) => !asset)) throw new Error("Every scene needs an uploaded image or video clip before a conventional media render can start.");
  if (sources.sceneVoiceoverPaths && sources.sceneVoiceoverPaths.length !== project.scenes.length) throw new Error("Recorded voiceover sources must match the saved scene order.");
  const dimensions = getRenderDimensions(project.aspectRatio, project.exportResolution);
  const binaries = getLocalRendererBinaries();
  const ffmpeg = input.ffmpegPath ?? binaries.ffmpeg;
  const ffprobe = input.ffprobePath ?? binaries.ffprobe;
  const transitionPlan = planTimelineTransitions(project.scenes);
  const sceneStarts = sceneStartSecondsOnFinishedTimeline(project.scenes, transitionPlan);
  const totalDuration = transitionPlan.finishedDurationSeconds;
  if (totalDuration < 1 || totalDuration > 1800) throw new Error("Render duration must be between 1 second and 30 minutes.");
  const workDirectory = await mkdtemp(path.join(os.tmpdir(), "uas-video-render-"));
  const filterPath = path.join(workDirectory, "filter.txt");
  const outputPath = path.resolve(input.outputPath);
  const partialPath = path.join(path.dirname(outputPath), `.${randomUUID()}.partial.mp4`);
  try {
    await mkdir(path.dirname(outputPath), { recursive: true });
    const args: string[] = ["-hide_banner", "-y", "-progress", "pipe:1", "-nostats"];
    const sourceAudioInputIndexes: Array<number | null> = [];
    const clipWindows: Array<{ availableSeconds: number }> = [];
    for (const [index, scene] of project.scenes.entries()) {
      const asset = sources.sceneAssetPaths[index]!;
      const isImage = /\.(png|jpe?g|webp|ppm)$/i.test(asset);
      if (scene.sourceAudioEnabled && isImage) throw new Error(`Scene ${index + 1} uses an image; only video clips can include source audio.`);
      if (isImage && (scene.sourceStartSeconds > 0 || scene.sourceEndSeconds !== null)) throw new Error(`Scene ${index + 1} uses an image; clip start/end must stay empty.`);
      if (isImage) {
        args.push("-loop", "1", "-framerate", "30", "-t", String(scene.durationSeconds), "-i", asset);
        clipWindows.push({ availableSeconds: scene.durationSeconds });
      } else {
        const window = await assertClipWindowIsValid(
          ffprobe,
          asset,
          scene.sourceStartSeconds,
          scene.sourceEndSeconds,
          scene.durationSeconds,
          scene.shortClipPolicy,
          index + 1,
        );
        clipWindows.push(window);
        const needsLoop = scene.shortClipPolicy === "loop" && window.availableSeconds + 0.05 < scene.durationSeconds;
        args.push(
          ...(scene.sourceStartSeconds > 0 ? ["-ss", seconds(scene.sourceStartSeconds)] : []),
          ...(scene.sourceEndSeconds !== null ? ["-to", seconds(scene.sourceEndSeconds)] : []),
          ...(needsLoop ? ["-stream_loop", "-1"] : []),
          "-i",
          asset,
        );
      }
      sourceAudioInputIndexes.push(scene.sourceAudioEnabled ? index : null);
    }
    for (const [index, scene] of project.scenes.entries()) {
      const asset = sources.sceneAssetPaths[index]!;
      if (scene.sourceAudioEnabled) await assertHasAudioStream(ffprobe, asset, index + 1);
    }
    const sceneVoiceoverInputIndexes: Array<number | null> = project.scenes.map(() => null);
    let nextInputIndex = project.scenes.length;
    if (project.voiceoverSettings.enabled && sources.sceneVoiceoverPaths) {
      sources.sceneVoiceoverPaths.forEach((voicePath, sceneIndex) => {
        if (!voicePath) return;
        sceneVoiceoverInputIndexes[sceneIndex] = nextInputIndex++;
        args.push("-i", voicePath);
      });
    }
    let musicIndex: number | undefined;
    if (sources.musicPath) {
      musicIndex = nextInputIndex++;
      args.push("-stream_loop", "-1", "-i", sources.musicPath);
    }
    let logoIndex: number | undefined;
    if (project.brandingSettings.enabled && sources.logoPath) {
      logoIndex = nextInputIndex;
      args.push("-loop", "1", "-framerate", "30", "-i", sources.logoPath);
    }
    const filter: string[] = [];
    const fontFile = getLocalVideoFontFile();
    const fontFileOption = fontFile ? `fontfile='${escapeFilterPath(fontFile)}':` : "";
    // Prepare per-scene video; overlapping dissolve/wipe use xfade (duration math shared with audio).
    project.scenes.forEach((scene, index) => {
      const duration = scene.durationSeconds;
      const transition = normalizeSceneTransition(scene.transition);
      const plan = transitionPlan.scenes[index]!;
      // Per-clip fade-through-black only when not using overlapping xfade for this join.
      const useClipFade = transition === "fade" && (index === 0 || !plan.xfadeName);
      const fadeDuration = useClipFade ? Math.min(0.5, duration / 4) : 0;
      const transitionFilter = fadeDuration
        ? `,fade=t=in:st=0:d=${seconds(fadeDuration)},fade=t=out:st=${seconds(duration - fadeDuration)}:d=${seconds(fadeDuration)}`
        : "";
      const available = clipWindows[index]?.availableSeconds ?? duration;
      const take = scene.shortClipPolicy === "freeze" ? Math.min(duration, available) : duration;
      const freezePad = scene.shortClipPolicy === "freeze" && available + 0.05 < duration
        ? `,tpad=stop_mode=clone:stop_duration=${seconds(duration - available)}`
        : "";
      filter.push(`[${index}:v]trim=duration=${seconds(take)},setpts=PTS-STARTPTS${freezePad},scale=${dimensions.width}:${dimensions.height}:force_original_aspect_ratio=increase,crop=${dimensions.width}:${dimensions.height},fps=30,setsar=1,format=yuv420p${transitionFilter}[scene${index}]`);
    });
    if (transitionPlan.usesOverlappingXfade && project.scenes.length > 1) {
      let prior = "scene0";
      let offset = project.scenes[0]!.durationSeconds;
      for (let index = 1; index < project.scenes.length; index += 1) {
        const plan = transitionPlan.scenes[index]!;
        const out = index === project.scenes.length - 1 ? "vbase" : `vx${index}`;
        if (plan.xfadeName && plan.overlapSeconds > 0) {
          const xOffset = Math.max(0, offset - plan.overlapSeconds);
          filter.push(`[${prior}][scene${index}]xfade=transition=${plan.xfadeName}:duration=${seconds(plan.overlapSeconds)}:offset=${seconds(xOffset)}[${out}]`);
          prior = out;
          offset += project.scenes[index]!.durationSeconds - plan.overlapSeconds;
        } else {
          // Non-overlapping join inside an otherwise-xfade timeline: concat two clips then continue.
          const mid = `vc${index}`;
          filter.push(`[${prior}][scene${index}]concat=n=2:v=1:a=0[${index === project.scenes.length - 1 ? "vbase" : mid}]`);
          prior = index === project.scenes.length - 1 ? "vbase" : mid;
          offset += project.scenes[index]!.durationSeconds;
        }
      }
    } else {
      const concatInputs = project.scenes.map((_, index) => `[scene${index}]`).join("");
      filter.push(`${concatInputs}concat=n=${project.scenes.length}:v=1:a=0[vbase]`);
    }
    let priorLabel = "vbase";
    let overlayNumber = 0;
    if (project.brandingSettings.enabled && project.brandingSettings.brandName.trim()) {
      const brandFile = path.join(workDirectory, "brand.txt");
      await writeFile(brandFile, project.brandingSettings.brandName.replace(/[\u0000-\u001f\u007f]/g, " "), "utf8");
      const nextLabel = `vtext${overlayNumber++}`;
      const color = project.brandingSettings.primaryColor.slice(1).toUpperCase();
      const brandTextColor = getBrandOverlayTextColor(project.brandingSettings.primaryColor);
      filter.push(`[${priorLabel}]drawtext=${fontFileOption}textfile='${escapeFilterPath(brandFile)}':fontcolor=${brandTextColor}:fontsize=${Math.max(20, Math.round(dimensions.height * 0.028))}:x=w-text_w-w*0.04:y=h*0.035:box=1:boxcolor=0x${color}@0.96:boxborderw=8:enable='between(t,0,${seconds(totalDuration)})'[${nextLabel}]`);
      priorLabel = nextLabel;
    }
    const mixer = timelineMixer(project);
    const keyframes = project.presenterSettings.timelineSettings?.keyframes || [];
    if (logoIndex !== undefined && !mixer.muteOverlay) {
      const overlayStart = Math.max(0, mixer.overlay.startSeconds);
      const overlayEnd = Math.min(totalDuration, Math.max(overlayStart + 0.1, mixer.overlay.endSeconds));
      const corner = overlayCornerToNormalized(mixer.overlay.position);
      const hasOpacityKf = keyframes.some((key) => key.targetId === "overlay-logo" && key.property === "opacity");
      const hasPosKf = keyframes.some((key) => key.targetId === "overlay-logo" && (key.property === "positionX" || key.property === "positionY"));
      const positions = ffmpegOverlayPositionExpressions(keyframes, "overlay-logo", corner);
      if (hasOpacityKf) {
        const opacityExpr = ffmpegOpacityExpression(keyframes, "overlay-logo", 1);
        filter.push(`[${logoIndex}:v]scale=${Math.round(dimensions.width * 0.16)}:${Math.round(dimensions.height * 0.16)}:force_original_aspect_ratio=decrease,format=rgba,geq=r='r(X\\,Y)':g='g(X\\,Y)':b='b(X\\,Y)':a='a(X\\,Y)*(${opacityExpr})'[brandlogo]`);
      } else {
        filter.push(`[${logoIndex}:v]scale=${Math.round(dimensions.width * 0.16)}:${Math.round(dimensions.height * 0.16)}:force_original_aspect_ratio=decrease,format=rgba[brandlogo]`);
      }
      const nextLabel = `vtext${overlayNumber++}`;
      const overlayXy = hasPosKf
        ? `x='${positions.x}':y='${positions.y}'`
        : mixer.overlay.position === "top-left"
          ? "x=W*0.04:y=H*0.04"
          : mixer.overlay.position === "top-right"
            ? "x=W-w-W*0.04:y=H*0.04"
            : mixer.overlay.position === "bottom-left"
              ? "x=W*0.04:y=H-h-H*0.04"
              : "x=W-w-W*0.04:y=H-h-H*0.04";
      filter.push(`[${priorLabel}][brandlogo]overlay=${overlayXy}:enable='between(t,${seconds(overlayStart)},${seconds(overlayEnd)})'[${nextLabel}]`);
      priorLabel = nextLabel;
    }
    for (const [index, scene] of project.scenes.entries()) {
      const elapsed = sceneStarts[index] || 0;
      const end = elapsed + scene.durationSeconds;
      const title = scene.title.trim();
      const captionsEnabled = project.subtitleSettings.enabled && !mixer.muteCaptions;
      const captionEntries = captionsEnabled
        ? (scene.captionCues.length
          ? scene.captionCues.map((cue) => ({
            start: elapsed + cue.startSeconds,
            end: elapsed + Math.min(cue.endSeconds, scene.durationSeconds),
            text: cue.text.trim(),
          }))
          : scene.narration.trim()
            ? [{ start: elapsed, end, text: scene.narration.trim() }]
            : [])
        : [];
      if (title) {
        const textPath = path.join(workDirectory, `title-${index}.txt`);
        await writeFile(textPath, title.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " "), "utf8");
        const nextLabel = `vtext${overlayNumber++}`;
        const fontSize = Math.max(32, Math.round(dimensions.height * 0.055));
        filter.push(`[${priorLabel}]drawtext=${fontFileOption}textfile='${escapeFilterPath(textPath)}':fontcolor=white:fontsize=${fontSize}:x=(w-text_w)/2:y=h*0.08:box=1:boxcolor=black@0.5:boxborderw=14:enable='between(t,${seconds(elapsed)},${seconds(end)})'[${nextLabel}]`);
        priorLabel = nextLabel;
      }
      const subtitleStyle = project.subtitleSettings.style.toLowerCase();
      for (const [cueIndex, cue] of captionEntries.entries()) {
        if (!cue.text) continue;
        const textPath = path.join(workDirectory, `caption-${index}-${cueIndex}.txt`);
        await writeFile(textPath, cue.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " "), "utf8");
        const nextLabel = `vtext${overlayNumber++}`;
        const fontSize = Math.max(24, Math.round(dimensions.height * (subtitleStyle === "bold" ? 0.045 : subtitleStyle === "minimal" ? 0.03 : 0.035)));
        const captionStyle = subtitleStyle === "bold"
          ? ":borderw=3:bordercolor=black"
          : subtitleStyle === "minimal"
            ? ":box=1:boxcolor=black@0.25:boxborderw=8"
            : ":box=1:boxcolor=black@0.5:boxborderw=14";
        filter.push(`[${priorLabel}]drawtext=${fontFileOption}textfile='${escapeFilterPath(textPath)}':fontcolor=white:fontsize=${fontSize}:x=(w-text_w)/2:y=h-text_h-h*0.08${captionStyle}:enable='between(t,${seconds(cue.start)},${seconds(cue.end)})'[${nextLabel}]`);
        priorLabel = nextLabel;
      }
    }
    const videoOutputLabel = priorLabel;
    const audioMix = buildAudioMixGraph({
      project,
      sceneVoiceoverInputIndexes,
      sceneSourceAudioInputIndexes: sourceAudioInputIndexes,
      ...(musicIndex !== undefined ? { musicInputIndex: musicIndex } : {}),
      finishedDurationSeconds: totalDuration,
      sceneStartSeconds: sceneStarts,
    });
    filter.push(...audioMix.filter);
    await writeFile(filterPath, filter.join(";\n"), "utf8");
    args.push(await getComplexFilterFileOption(ffmpeg), filterPath, "-map", `[${videoOutputLabel}]`, "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
    if (audioMix.outputLabel) args.push("-map", `[${audioMix.outputLabel}]`, "-c:a", "aac", "-b:a", "192k");
    args.push("-t", String(totalDuration), "-f", "mp4", partialPath);
    await runFfmpeg(ffmpeg, args, totalDuration, input.onProgress, input.signal);
    ensureAborted(input.signal);
    const probe = await execFile(ffprobe, ["-v", "error", "-show_entries", "format=duration,size:stream=codec_type,width,height", "-of", "json", partialPath], { timeout: 15000, windowsHide: true });
    const info = JSON.parse(probe.stdout) as { format?: { duration?: string; size?: string }; streams?: Array<{ codec_type?: string; width?: number; height?: number }> };
    const videoStream = info.streams?.find((stream) => stream.codec_type === "video");
    const duration = Number(info.format?.duration);
    if (
      !videoStream
      || !validateExportDimensions(
        { width: Number(videoStream.width) || 0, height: Number(videoStream.height) || 0 },
        { width: dimensions.width, height: dimensions.height },
      )
      || !Number.isFinite(duration)
      || Math.abs(duration - totalDuration) > 1.5
    ) {
      throw new Error("The finished video did not pass its resolution and duration checks.");
    }
    if ((audioMix.hasMusic || audioMix.hasVoiceover) && !info.streams?.some((stream) => stream.codec_type === "audio")) throw new Error("The finished video is missing its requested audio track.");
    if (!Number(info.format?.size) || Number(info.format?.size) < 128) throw new Error("The finished video file is unexpectedly small or empty.");
    await rename(partialPath, outputPath);
    input.onProgress?.(100);
    const stats = await stat(outputPath);
    return { outputPath, width: dimensions.width, height: dimensions.height, durationSeconds: duration, hasMusic: audioMix.hasMusic, hasVoiceover: audioMix.hasVoiceover, fileSizeBytes: stats.size };
  } finally {
    await unlink(partialPath).catch(() => undefined);
    await rm(workDirectory, { recursive: true, force: true });
  }
}
