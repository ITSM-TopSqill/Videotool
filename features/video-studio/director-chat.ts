/**
 * Local Director Chat — multi-turn interview for video briefs.
 * No generative LLM: keyword + slot fill only. Honest about gating.
 */

export type DirectorHubMode = "text" | "script" | "images" | "video";

export type DirectorChatSlots = {
  topic?: string;
  title?: string;
  mode?: DirectorHubMode;
  durationSeconds?: number;
  aspectRatio?: string;
  visualStyle?: string;
  audience?: string;
  language?: string;
  script?: string;
  purpose?: string;
};

export type DirectorChatPhase = "idle" | "collecting" | "ready" | "routed_library";

export type DirectorChatMessage = {
  role: "user" | "system";
  text: string;
  choices?: string[];
};

export type DirectorLibraryTab = "images" | "voices" | "avatars" | "videos";
export type DirectorModality = "video" | "image" | "audio" | "character" | "world";

export type DirectorChatTurnResult = {
  slots: DirectorChatSlots;
  phase: DirectorChatPhase;
  replies: DirectorChatMessage[];
  shouldGenerate: boolean;
  libraryRoute?: DirectorLibraryTab;
  modality?: DirectorModality;
  awaitingSlot?: DirectorSlotKey | null;
};

export type DirectorSlotKey =
  | "topic"
  | "mode"
  | "duration"
  | "aspect"
  | "style"
  | "audience"
  | "confirm";

export const DIRECTOR_STARTER_CHIPS = [
  "Make a real estate video",
  "Product demo 30 seconds vertical",
  "How-to explainer with a script",
  "Images to video from my library",
  "Short social reel cinematic",
];

const ASPECT_CHOICES = ["9:16", "16:9", "1:1", "4:5"];
const STYLE_CHOICES = ["Cinematic", "Clean corporate", "Energetic social", "Documentary", "Minimal"];
const DURATION_CHOICES = ["15", "30", "60", "90"];
const MODE_CHOICES = ["Text to Video", "Script to Video", "Images to Video", "Video to Video"];
const CONFIRM_CHOICES = ["Yes, generate", "Change duration", "Change aspect", "Change style", "Start over"];

export function emptyDirectorSlots(): DirectorChatSlots {
  return {};
}

export function questionForSlot(slot: DirectorSlotKey, slots: DirectorChatSlots): DirectorChatMessage {
  switch (slot) {
    case "topic":
      return {
        role: "system",
        text: "What should this video be about? Describe the topic, product, or story in a sentence or two.",
      };
    case "mode":
      return {
        role: "system",
        text: "How do you want to build it?",
        choices: MODE_CHOICES,
      };
    case "duration":
      return {
        role: "system",
        text: `How long should “${slots.title || slots.topic || "this video"}” run? Pick a length or type seconds (15–1800).`,
        choices: DURATION_CHOICES.map((value) => `${value}s`),
      };
    case "aspect":
      return {
        role: "system",
        text: "Which aspect ratio fits the platform?",
        choices: ASPECT_CHOICES,
      };
    case "style":
      return {
        role: "system",
        text: "What visual style should we aim for?",
        choices: STYLE_CHOICES,
      };
    case "audience":
      return {
        role: "system",
        text: "Who is the audience? (optional — reply Skip to continue)",
        choices: ["General audience", "Customers", "Investors", "Skip"],
      };
    case "confirm":
      return {
        role: "system",
        text: summarizeBrief(slots) + "\n\nReady to generate? This prepares a storyboard, saves the project, then exports conventionally (AI motion stays gated until approved).",
        choices: CONFIRM_CHOICES,
      };
    default:
      return { role: "system", text: "Tell me what video you want to make." };
  }
}

export function summarizeBrief(slots: DirectorChatSlots): string {
  const lines = [
    "Here’s the brief so far:",
    `• Topic: ${slots.topic || "—"}`,
    `• Title: ${slots.title || "—"}`,
    `• Mode: ${labelForMode(slots.mode || "text")}`,
    `• Duration: ${slots.durationSeconds ? `${slots.durationSeconds}s` : "—"}`,
    `• Aspect: ${slots.aspectRatio || "—"}`,
    `• Style: ${slots.visualStyle || "—"}`,
    `• Audience: ${slots.audience || "General"}`,
    `• Language: ${slots.language || "English"}`,
  ];
  return lines.join("\n");
}

function labelForMode(mode: DirectorHubMode): string {
  switch (mode) {
    case "script":
      return "Script to Video";
    case "images":
      return "Images to Video";
    case "video":
      return "Video to Video";
    default:
      return "Text to Video";
  }
}

export function nextMissingSlot(slots: DirectorChatSlots): DirectorSlotKey | null {
  if (!slots.topic?.trim()) return "topic";
  if (!slots.mode) return "mode";
  if (!slots.durationSeconds) return "duration";
  if (!slots.aspectRatio) return "aspect";
  if (!slots.visualStyle) return "style";
  if (slots.audience === undefined) return "audience";
  return "confirm";
}

export function parseDirectorUtterance(text: string, current: DirectorChatSlots): Partial<DirectorChatSlots> {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  const patch: Partial<DirectorChatSlots> = {};

  const durationMatch = lower.match(/\b(\d{1,4})\s*(s|sec|secs|second|seconds)\b/)
    || lower.match(/\b(\d{1,4})\s*s\b/)
    || (/^\d{1,4}s?$/.test(lower) ? lower.match(/^(\d{1,4})/) : null);
  if (durationMatch) {
    const seconds = Number(durationMatch[1]);
    if (seconds >= 10 && seconds <= 1800) patch.durationSeconds = seconds;
    else if (seconds >= 1 && seconds < 10) patch.durationSeconds = Math.max(10, seconds);
  }
  // bare choice like "30" or "30s" when answering duration
  if (/^\d{2,4}s?$/.test(lower)) {
    const seconds = Number(lower.replace(/s$/, ""));
    if (seconds >= 10 && seconds <= 1800) patch.durationSeconds = seconds;
  }

  for (const ratio of ASPECT_CHOICES) {
    if (lower.includes(ratio.toLowerCase()) || lower === ratio.replace(":", "x") || lower === ratio.replace(":", "/")) {
      patch.aspectRatio = ratio;
      break;
    }
  }
  if (/\b(vertical|reel|tiktok|shorts?|reels)\b/.test(lower) && !patch.aspectRatio) patch.aspectRatio = "9:16";
  if (/\b(youtube|landscape|widescreen|horizontal)\b/.test(lower) && !patch.aspectRatio) patch.aspectRatio = "16:9";
  if (/\b(square|instagram post)\b/.test(lower) && !patch.aspectRatio) patch.aspectRatio = "1:1";

  if (/\b(script|explainer|how-?to|narration)\b/.test(lower)) patch.mode = "script";
  else if (/\b(images? to video|from images?|photo slideshow|stills?)\b/.test(lower)) patch.mode = "images";
  else if (/\b(video to video|transform (this |my )?clip|reframe)\b/.test(lower)) patch.mode = "video";
  else if (/\b(text to video|from (a )?brief|from text)\b/.test(lower)) patch.mode = "text";
  if (lower === "text to video") patch.mode = "text";
  if (lower === "script to video") patch.mode = "script";
  if (lower === "images to video") patch.mode = "images";
  if (lower === "video to video") patch.mode = "video";

  for (const style of STYLE_CHOICES) {
    if (lower.includes(style.toLowerCase())) {
      patch.visualStyle = style;
      break;
    }
  }
  if (/\bcinematic\b/.test(lower) && !patch.visualStyle) patch.visualStyle = "Cinematic";
  if (/\b(corporate|professional)\b/.test(lower) && !patch.visualStyle) patch.visualStyle = "Clean corporate";
  if (/\b(energetic|upbeat|social)\b/.test(lower) && !patch.visualStyle) patch.visualStyle = "Energetic social";
  if (/\bdocumentary\b/.test(lower) && !patch.visualStyle) patch.visualStyle = "Documentary";
  if (/\bminimal\b/.test(lower) && !patch.visualStyle) patch.visualStyle = "Minimal";

  if (/\b(hindi|hinglish|english|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi)\b/.test(lower)) {
    const lang = lower.match(/\b(hindi|hinglish|english|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi)\b/)?.[1];
    if (lang) patch.language = lang[0].toUpperCase() + lang.slice(1);
  }

  if (lower === "general audience" || lower === "customers" || lower === "investors") {
    patch.audience = trimmed;
  } else if (/^audience\s*:\s*.+/i.test(trimmed)) {
    patch.audience = trimmed.replace(/^audience\s*:\s*/i, "").trim().slice(0, 200);
  } else if (/^for\s+(general audience|customers|investors|viewers|buyers)\b/i.test(trimmed)) {
    patch.audience = trimmed.replace(/^for\s+/i, "").trim().slice(0, 200);
  }

  const looksLikeBrief = trimmed.length >= 12
    && !/^(yes|no|ok|okay|generate|start over|skip|change )/i.test(trimmed)
    && !ASPECT_CHOICES.some((ratio) => lower === ratio.toLowerCase())
    && !/^\d{1,4}s?$/.test(lower)
    && !MODE_CHOICES.some((mode) => lower === mode.toLowerCase())
    && !STYLE_CHOICES.some((style) => lower === style.toLowerCase());

  if (looksLikeBrief && !current.topic) {
    patch.topic = trimmed.slice(0, 5000);
    if (!current.title) {
      const titleSeed = trimmed
        .replace(/\b\d{1,4}\s*(s|sec|secs|second|seconds)\b/gi, "")
        .replace(/\b(9:16|16:9|1:1|4:5|3:2)\b/g, "")
        .replace(/\b(vertical|reel|tiktok|youtube|cinematic|make a|create a|generate a)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      patch.title = (titleSeed.slice(0, 80) || "Untitled video").replace(/^./, (char) => char.toUpperCase());
    }
  } else if (looksLikeBrief && current.topic && nextMissingSlot(current) === "topic") {
    patch.topic = trimmed.slice(0, 5000);
  }

  if (patch.mode === "script" && looksLikeBrief) {
    patch.script = trimmed.slice(0, 20000);
  }

  return patch;
}

function detectLibraryOnlyIntent(lower: string): { modality: DirectorModality; libraryRoute: DirectorLibraryTab; message: string } | null {
  if (/\b(upload images?|image library|pick (an )?image)\b/.test(lower) && !/\b(video|generate|make)\b/.test(lower)) {
    return { modality: "image", libraryRoute: "images", message: "Opening Image library. Generative Create Image stays gated — upload or pick a still." };
  }
  if (/\b(voice over|upload voice|music library|sfx)\b/.test(lower) && !/\b(make|generate).*(video)\b/.test(lower)) {
    return { modality: "audio", libraryRoute: "voices", message: "Opening Audio / Voices library. TTS stays gated — upload a clip to mix." };
  }
  if (/\b(pick (an )?avatar|character library)\b/.test(lower)) {
    return { modality: "character", libraryRoute: "avatars", message: "Opening Character / Avatars. Lip-sync stays gated — pick a presenter portrait." };
  }
  if (/\b(world plate|environment plate|background plate)\b/.test(lower)) {
    return { modality: "world", libraryRoute: "images", message: "Opening World plates (image library). Immersive 3D world gen stays gated." };
  }
  return null;
}

function isAffirmative(lower: string): boolean {
  return /^(yes|y|yeah|yep|ok|okay|generate|go|do it|start|yes,? generate|ready)\b/.test(lower)
    || lower === "yes, generate";
}

function isReset(lower: string): boolean {
  return /^(start over|reset|cancel|new brief|restart)\b/.test(lower);
}

function isSkip(lower: string): boolean {
  return /^(skip|no audience|none|n\/a|na)\b/.test(lower);
}

export function processDirectorTurn(input: {
  text: string;
  slots: DirectorChatSlots;
  phase: DirectorChatPhase;
  awaitingSlot?: DirectorSlotKey | null;
}): DirectorChatTurnResult {
  const text = input.text.trim();
  const lower = text.toLowerCase();
  const replies: DirectorChatMessage[] = [];

  if (!text) {
    return {
      slots: input.slots,
      phase: input.phase,
      replies: [{ role: "system", text: "Type what you want to create, or pick a suggestion." }],
      shouldGenerate: false,
      awaitingSlot: input.awaitingSlot ?? nextMissingSlot(input.slots),
    };
  }

  if (isReset(lower)) {
    const slots = emptyDirectorSlots();
    const question = questionForSlot("topic", slots);
    return {
      slots,
      phase: "collecting",
      replies: [{ role: "system", text: "Cleared. Let’s start a new video brief." }, question],
      shouldGenerate: false,
      awaitingSlot: "topic",
      modality: "video",
    };
  }

  const libraryOnly = detectLibraryOnlyIntent(lower);
  if (libraryOnly && input.phase === "idle") {
    return {
      slots: input.slots,
      phase: "routed_library",
      replies: [{ role: "system", text: libraryOnly.message }],
      shouldGenerate: false,
      libraryRoute: libraryOnly.libraryRoute,
      modality: libraryOnly.modality,
      awaitingSlot: null,
    };
  }

  let slots: DirectorChatSlots = { ...input.slots };
  const awaiting = input.awaitingSlot ?? (input.phase === "ready" ? "confirm" : nextMissingSlot(slots));

  // Slot-specific answers
  if (awaiting === "duration" && /^\d{1,4}s?$/.test(lower)) {
    const seconds = Number(lower.replace(/s$/, ""));
    if (seconds >= 10 && seconds <= 1800) slots = { ...slots, durationSeconds: seconds };
  } else if (awaiting === "aspect" && ASPECT_CHOICES.some((ratio) => lower === ratio.toLowerCase())) {
    slots = { ...slots, aspectRatio: ASPECT_CHOICES.find((ratio) => ratio.toLowerCase() === lower) };
  } else if (awaiting === "style") {
    const style = STYLE_CHOICES.find((item) => item.toLowerCase() === lower) || parseDirectorUtterance(text, slots).visualStyle;
    if (style) slots = { ...slots, visualStyle: style };
  } else if (awaiting === "mode") {
    const parsedMode = parseDirectorUtterance(text, slots).mode;
    if (parsedMode) slots = { ...slots, mode: parsedMode };
  } else if (awaiting === "audience") {
    if (isSkip(lower)) slots = { ...slots, audience: "" };
    else slots = { ...slots, audience: text.slice(0, 200) };
  } else if (awaiting === "topic") {
    slots = {
      ...slots,
      topic: text.slice(0, 5000),
      title: slots.title || text.slice(0, 80),
      script: slots.mode === "script" ? text.slice(0, 20000) : slots.script,
    };
  } else if (awaiting === "confirm") {
    if (isAffirmative(lower)) {
      const complete = withDefaults(slots);
      return {
        slots: complete,
        phase: "ready",
        replies: [{
          role: "system",
          text: "Generating now — preparing storyboard, saving, then Export MP4 (or AI job if a provider is approved). Stay on Create / Jobs to follow progress.",
        }],
        shouldGenerate: true,
        modality: "video",
        awaitingSlot: null,
      };
    }
    if (/change duration/.test(lower)) {
      const next = { ...slots, durationSeconds: undefined };
      const question = questionForSlot("duration", next);
      return { slots: next, phase: "collecting", replies: [question], shouldGenerate: false, awaitingSlot: "duration", modality: "video" };
    }
    if (/change aspect/.test(lower)) {
      const next = { ...slots, aspectRatio: undefined };
      const question = questionForSlot("aspect", next);
      return { slots: next, phase: "collecting", replies: [question], shouldGenerate: false, awaitingSlot: "aspect", modality: "video" };
    }
    if (/change style/.test(lower)) {
      const next = { ...slots, visualStyle: undefined };
      const question = questionForSlot("style", next);
      return { slots: next, phase: "collecting", replies: [question], shouldGenerate: false, awaitingSlot: "style", modality: "video" };
    }
    replies.push({ role: "system", text: "Reply “Yes, generate” when ready, or ask to change duration / aspect / style." });
    return {
      slots,
      phase: "ready",
      replies: [...replies, questionForSlot("confirm", withDefaults(slots))],
      shouldGenerate: false,
      awaitingSlot: "confirm",
      modality: "video",
    };
  }

  // Merge free-text entity extraction for multi-entity first messages
  const extracted = parseDirectorUtterance(text, slots);
  slots = {
    ...slots,
    ...extracted,
    topic: extracted.topic || slots.topic,
    title: extracted.title || slots.title,
    script: extracted.script || slots.script,
  };

  if (awaiting === "audience" && isSkip(lower)) {
    slots = { ...slots, audience: "" };
  }

  // Images/video modes need a note when selected
  if (slots.mode === "images" && !slots.topic) {
    slots = { ...slots, topic: "Images-to-video sequence from library stills", title: slots.title || "Images to video" };
  }
  if (slots.mode === "video" && !slots.topic) {
    slots = { ...slots, topic: "Video-to-video transform from a source clip", title: slots.title || "Video to video" };
  }

  const missing = nextMissingSlot(slots);
  if (!missing || missing === "confirm") {
    const complete = withDefaults(slots);
    return {
      slots: complete,
      phase: "ready",
      replies: [questionForSlot("confirm", complete)],
      shouldGenerate: false,
      awaitingSlot: "confirm",
      modality: "video",
    };
  }

  const question = questionForSlot(missing, slots);
  const ackParts: string[] = [];
  if (extracted.durationSeconds || slots.durationSeconds) ackParts.push(`${slots.durationSeconds}s`);
  if (extracted.aspectRatio || (awaiting !== "aspect" && slots.aspectRatio)) ackParts.push(slots.aspectRatio || "");
  if (extracted.visualStyle) ackParts.push(slots.visualStyle || "");
  const ack = ackParts.filter(Boolean).length
    ? [{ role: "system" as const, text: `Got it${ackParts.filter(Boolean).length ? ` (${ackParts.filter(Boolean).join(" · ")})` : ""}.` }]
    : [];

  return {
    slots,
    phase: "collecting",
    replies: [...ack, question],
    shouldGenerate: false,
    awaitingSlot: missing,
    modality: "video",
  };
}

function withDefaults(slots: DirectorChatSlots): DirectorChatSlots {
  return {
    ...slots,
    mode: slots.mode || "text",
    durationSeconds: slots.durationSeconds || 30,
    aspectRatio: slots.aspectRatio || "9:16",
    visualStyle: slots.visualStyle || "Cinematic",
    audience: slots.audience ?? "General audience",
    language: slots.language || "English",
    title: slots.title || (slots.topic ? slots.topic.slice(0, 80) : "Untitled video"),
    topic: slots.topic || "Untitled video brief",
    purpose: slots.purpose || "Brand awareness",
  };
}

export function slotsToEditorFields(slots: DirectorChatSlots): {
  title: string;
  brief: string;
  script: string;
  durationSeconds: number;
  aspectRatio: string;
  visualStyle: string;
  audience: string;
  language: string;
  purpose: string;
  hubMode: DirectorHubMode;
  i2vPrompt?: string;
  v2vPrompt?: string;
} {
  const complete = withDefaults(slots);
  const hubMode = complete.mode || "text";
  return {
    title: complete.title || "Untitled video",
    brief: complete.topic || "",
    script: hubMode === "script" ? (complete.script || complete.topic || "") : (complete.script || ""),
    durationSeconds: complete.durationSeconds || 30,
    aspectRatio: complete.aspectRatio || "9:16",
    visualStyle: complete.visualStyle || "Cinematic",
    audience: complete.audience || "General audience",
    language: complete.language || "English",
    purpose: complete.purpose || "Brand awareness",
    hubMode,
    i2vPrompt: hubMode === "images" ? (complete.topic || "") : undefined,
    v2vPrompt: hubMode === "video" ? (complete.topic || "") : undefined,
  };
}

export function openingDirectorMessage(): DirectorChatMessage {
  return {
    role: "system",
    text: "I’m your local Director — I’ll ask a few questions, then Generate prepares a storyboard and exports MP4. Generative chat models stay gated. What video do you want to make?",
    choices: DIRECTOR_STARTER_CHIPS,
  };
}
