/** Client-safe T2V prompt compose/parse (no sharp / filesystem). */

export type TextToVideoAiSettings = {
  prompt: string;
  negativePrompt?: string;
  stylePreset?: string;
  cameraMovement?: string;
  seed?: number | null;
};

/** Structured prompt header for generative T2V adapters (fal/Runway/Wan). */
export function composeTextToVideoGenerationPrompt(settings: TextToVideoAiSettings): string {
  const prompt = settings.prompt.trim();
  if (!prompt || prompt.length > 3500) throw new Error("AI Text-to-Video prompt must be between 1 and 3500 characters.");
  const negative = (settings.negativePrompt || "").trim().slice(0, 1000);
  const style = (settings.stylePreset || "").trim().slice(0, 120);
  const camera = (settings.cameraMovement || "").trim().slice(0, 80);
  const seed = settings.seed === null || settings.seed === undefined ? "" : String(Math.floor(settings.seed));
  return [
    "[[uas-t2v-options]]",
    `negativePrompt=${JSON.stringify(negative)}`,
    `stylePreset=${JSON.stringify(style)}`,
    `cameraMovement=${JSON.stringify(camera)}`,
    `seed=${JSON.stringify(seed)}`,
    "[[/uas-t2v-options]]",
    prompt,
  ].join("\n").slice(0, 4000);
}

export function parseTextToVideoGenerationPrompt(raw: string): TextToVideoAiSettings {
  const text = raw.trim();
  const match = text.match(/\[\[uas-t2v-options\]\]([\s\S]*?)\[\[\/uas-t2v-options\]\]/);
  if (!match) return { prompt: text.slice(0, 3500) };
  const block = match[1] || "";
  const read = (key: string) => {
    const line = block.split(/\r?\n/).find((entry) => entry.startsWith(`${key}=`));
    if (!line) return "";
    try { return JSON.parse(line.slice(key.length + 1)) as string; } catch { return line.slice(key.length + 1); }
  };
  const seedRaw = read("seed");
  return {
    prompt: text.slice(match.index! + match[0].length).trim().slice(0, 3500) || "Text to video",
    negativePrompt: read("negativePrompt").slice(0, 1000),
    stylePreset: read("stylePreset").slice(0, 120),
    cameraMovement: read("cameraMovement").slice(0, 80),
    seed: seedRaw ? Number(seedRaw) : null,
  };
}
