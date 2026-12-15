/**
 * Keyframe data model + interpolation for supported animated timeline properties.
 * Currently supported: volume, opacity, positionX, positionY (normalized 0–1 for positions).
 */

export type KeyframeProperty = "volume" | "opacity" | "positionX" | "positionY";
export type KeyframeEasing = "hold" | "linear";

export type TimelineKeyframe = {
  id: string;
  /** Absolute seconds on the finished timeline. */
  timeSeconds: number;
  property: KeyframeProperty;
  value: number;
  easing: KeyframeEasing;
  /** Optional clip/track target id (e.g. music-0, overlay-logo, video-0). */
  targetId: string;
};

export type KeyframeTrack = {
  targetId: string;
  property: KeyframeProperty;
  keys: TimelineKeyframe[];
};

const PROPERTY_BOUNDS: Record<KeyframeProperty, { min: number; max: number }> = {
  volume: { min: 0, max: 1 },
  opacity: { min: 0, max: 1 },
  positionX: { min: 0, max: 1 },
  positionY: { min: 0, max: 1 },
};

export function clampKeyframeValue(property: KeyframeProperty, value: number): number {
  const bounds = PROPERTY_BOUNDS[property];
  if (!Number.isFinite(value)) return bounds.min;
  return Math.min(bounds.max, Math.max(bounds.min, value));
}

export function validateKeyframe(raw: unknown): TimelineKeyframe {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("Keyframe must be an object.");
  const input = raw as Record<string, unknown>;
  const property = input.property;
  if (property !== "volume" && property !== "opacity" && property !== "positionX" && property !== "positionY") {
    throw new Error("Unsupported keyframe property.");
  }
  const easing = input.easing === "hold" ? "hold" : "linear";
  const timeSeconds = typeof input.timeSeconds === "number" ? input.timeSeconds : Number.NaN;
  if (!Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > 1800) {
    throw new Error("Keyframe time must be between 0 and 1800 seconds.");
  }
  const value = clampKeyframeValue(property, typeof input.value === "number" ? input.value : Number.NaN);
  const targetId = typeof input.targetId === "string" && input.targetId.trim() ? input.targetId.trim().slice(0, 80) : "global";
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim().slice(0, 80) : `kf-${property}-${timeSeconds}`;
  return { id, timeSeconds: Number(timeSeconds.toFixed(3)), property, value, easing, targetId };
}

export function validateKeyframeList(raw: unknown): TimelineKeyframe[] {
  if (raw === undefined || raw === null || raw === "") return [];
  if (!Array.isArray(raw) || raw.length > 200) throw new Error("At most 200 keyframes are supported.");
  const keys = raw.map((item) => validateKeyframe(item));
  return keys.sort((a, b) => a.timeSeconds - b.timeSeconds || a.property.localeCompare(b.property));
}

export function upsertKeyframe(keys: TimelineKeyframe[], next: TimelineKeyframe): TimelineKeyframe[] {
  const validated = validateKeyframe(next);
  const without = keys.filter((key) => !(key.targetId === validated.targetId && key.property === validated.property && Math.abs(key.timeSeconds - validated.timeSeconds) < 0.001));
  return validateKeyframeList([...without, validated]);
}

export function removeKeyframe(keys: TimelineKeyframe[], id: string): TimelineKeyframe[] {
  return keys.filter((key) => key.id !== id);
}

export function groupKeyframes(keys: TimelineKeyframe[]): KeyframeTrack[] {
  const map = new Map<string, TimelineKeyframe[]>();
  for (const key of keys) {
    const group = `${key.targetId}::${key.property}`;
    const list = map.get(group) || [];
    list.push(key);
    map.set(group, list);
  }
  return [...map.entries()].map(([group, list]) => {
    const [targetId, property] = group.split("::") as [string, KeyframeProperty];
    return { targetId, property, keys: list.sort((a, b) => a.timeSeconds - b.timeSeconds) };
  });
}

/** Evaluate interpolated property value at time for a target. */
export function evaluateKeyframeValue(
  keys: TimelineKeyframe[],
  input: { targetId: string; property: KeyframeProperty; timeSeconds: number; fallback: number },
): number {
  const series = keys
    .filter((key) => key.targetId === input.targetId && key.property === input.property)
    .sort((a, b) => a.timeSeconds - b.timeSeconds);
  if (!series.length) return clampKeyframeValue(input.property, input.fallback);
  if (input.timeSeconds <= series[0]!.timeSeconds) return series[0]!.value;
  const last = series[series.length - 1]!;
  if (input.timeSeconds >= last.timeSeconds) return last.value;
  for (let index = 0; index < series.length - 1; index += 1) {
    const left = series[index]!;
    const right = series[index + 1]!;
    if (input.timeSeconds >= left.timeSeconds && input.timeSeconds <= right.timeSeconds) {
      if (right.easing === "hold" || left.easing === "hold") return left.value;
      const span = Math.max(0.0001, right.timeSeconds - left.timeSeconds);
      const t = (input.timeSeconds - left.timeSeconds) / span;
      return Number(clampKeyframeValue(input.property, left.value + (right.value - left.value) * t).toFixed(4));
    }
  }
  return clampKeyframeValue(input.property, input.fallback);
}

/** Build FFmpeg volume expression from music keyframes (eval at discrete segments). */
export function musicVolumeAtTime(keys: TimelineKeyframe[], timeSeconds: number, fallback: number): number {
  return evaluateKeyframeValue(keys, {
    targetId: "music-0",
    property: "volume",
    timeSeconds,
    fallback,
  });
}

/**
 * Piecewise FFmpeg expression for a numeric keyframe property (volume, opacity, positions).
 * Linear segments become `a+((t-t0)/(t1-t0))*(b-a)` nested ifs; hold uses left value.
 */
export function ffmpegKeyframeExpression(
  keys: TimelineKeyframe[],
  input: { targetId: string; property: KeyframeProperty; fallback: number },
): string {
  const series = keys
    .filter((key) => key.targetId === input.targetId && key.property === input.property)
    .sort((a, b) => a.timeSeconds - b.timeSeconds);
  if (!series.length) return Number(clampKeyframeValue(input.property, input.fallback)).toFixed(4);
  const format = (value: number) => Number(clampKeyframeValue(input.property, value)).toFixed(4);
  let expr = format(series[series.length - 1]!.value);
  for (let index = series.length - 2; index >= 0; index -= 1) {
    const left = series[index]!;
    const right = series[index + 1]!;
    const t0 = left.timeSeconds.toFixed(3);
    const t1 = right.timeSeconds.toFixed(3);
    const span = Math.max(0.0001, right.timeSeconds - left.timeSeconds);
    const segment = right.easing === "hold" || left.easing === "hold"
      ? format(left.value)
      : `(${format(left.value)}+((t-${t0})/${span.toFixed(4)})*(${format(right.value)}-${format(left.value)}))`;
    expr = `if(lt(t\\,${t1})\\,${segment}\\,${expr})`;
  }
  expr = `if(lt(t\\,${series[0]!.timeSeconds.toFixed(3)})\\,${format(series[0]!.value)}\\,${expr})`;
  return expr;
}

/** Music volume expression (alias for FFmpeg volume filter). */
export function ffmpegVolumeExpression(
  keys: TimelineKeyframe[],
  targetId: string,
  fallback: number,
): string {
  return ffmpegKeyframeExpression(keys, { targetId, property: "volume", fallback });
}

/** Overlay opacity expression for colorchannelmixer / geq alpha. */
export function ffmpegOpacityExpression(
  keys: TimelineKeyframe[],
  targetId: string,
  fallback: number,
): string {
  return ffmpegKeyframeExpression(keys, { targetId, property: "opacity", fallback });
}

/**
 * Overlay X/Y expressions in FFmpeg overlay filter coordinates.
 * positionX/Y are normalized 0–1 across (W-w) / (H-h); fallbacks use named corner presets.
 */
export function ffmpegOverlayPositionExpressions(
  keys: TimelineKeyframe[],
  targetId: string,
  fallback: { positionX: number; positionY: number },
): { x: string; y: string } {
  const hasX = keys.some((key) => key.targetId === targetId && key.property === "positionX");
  const hasY = keys.some((key) => key.targetId === targetId && key.property === "positionY");
  const xNorm = hasX
    ? ffmpegKeyframeExpression(keys, { targetId, property: "positionX", fallback: fallback.positionX })
    : Number(clampKeyframeValue("positionX", fallback.positionX)).toFixed(4);
  const yNorm = hasY
    ? ffmpegKeyframeExpression(keys, { targetId, property: "positionY", fallback: fallback.positionY })
    : Number(clampKeyframeValue("positionY", fallback.positionY)).toFixed(4);
  return {
    x: `(W-w)*(${xNorm})`,
    y: `(H-h)*(${yNorm})`,
  };
}

/** Map named overlay corner to normalized fallbacks (matches prior static placement). */
export function overlayCornerToNormalized(
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right",
): { positionX: number; positionY: number } {
  switch (position) {
    case "top-left":
      return { positionX: 0.04, positionY: 0.04 };
    case "top-right":
      return { positionX: 0.96, positionY: 0.04 };
    case "bottom-left":
      return { positionX: 0.04, positionY: 0.96 };
    case "bottom-right":
    default:
      return { positionX: 0.96, positionY: 0.96 };
  }
}
