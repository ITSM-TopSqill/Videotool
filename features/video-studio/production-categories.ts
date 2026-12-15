/**
 * Multi-purpose Video Production categories (Part 2).
 * These are production workflows inside one Video Studio — not disconnected demos.
 * Selecting a category guides the planner and default modes; it does not claim AI engines are ready.
 */

export const VIDEO_PRODUCTION_CATEGORIES = [
  {
    id: "cinematic-movie",
    name: "Cinematic and movie production",
    description: "Short films, movie scenes, trailers, cinematic storytelling, multi-scene films, documentaries, music videos, story-driven ads.",
    subtypes: [
      "short-film",
      "movie-scene",
      "trailer-teaser",
      "cinematic-story",
      "multi-scene-film",
      "documentary-film",
      "music-video",
      "story-driven-ad",
    ],
    defaultModes: ["text-to-video", "image-to-video", "clip-to-video", "video-to-video"] as const,
    preferredAspectRatios: ["16:9", "9:16"] as const,
    typicalDurationSeconds: { min: 15, max: 600 },
    enginesHint: ["T2V", "I2V", "multi-scene orchestration", "conventional timeline"],
    status: "in_development" as const,
  },
  {
    id: "animation-cartoons",
    name: "Animation and cartoons",
    description: "2D/3D animation, cartoons, original characters, anime-inspired originals, motion graphics, animated explainers and series.",
    subtypes: [
      "2d-animation",
      "3d-animation",
      "cartoon",
      "character-animation",
      "anime-inspired",
      "motion-graphics",
      "animated-explainer",
      "animated-episode",
    ],
    defaultModes: ["text-to-video", "image-to-video", "image-sequence-to-video"] as const,
    preferredAspectRatios: ["16:9", "9:16", "1:1"] as const,
    typicalDurationSeconds: { min: 10, max: 300 },
    enginesHint: ["animation-capable T2V/I2V", "image sequence", "style controls"],
    /** Deferred from active eight-category professional completion — code preserved. */
    status: "deferred" as const,
  },
  {
    id: "podcasts-conversations",
    name: "Podcasts and conversations",
    description: "Solo/duo/panel podcasts, interviews, virtual hosts, audio-to-video, multi-speaker and multi-camera-style editing, clips.",
    subtypes: [
      "solo-podcast",
      "two-person-podcast",
      "panel",
      "interview-podcast",
      "virtual-host",
      "audio-to-video",
      "multi-speaker",
      "podcast-highlights",
    ],
    defaultModes: ["clip-to-video", "long-video-repurposing", "video-enhancement"] as const,
    preferredAspectRatios: ["16:9", "1:1", "9:16"] as const,
    typicalDurationSeconds: { min: 30, max: 3600 },
    enginesHint: ["ASR", "TTS", "presenter/avatar", "highlight discovery", "conventional multitrack"],
    status: "in_development" as const,
  },
  {
    id: "interviews-presenters",
    name: "Interviews and presenters",
    description: "Business/expert interviews, testimonials, executive messages, talking presenters, AI avatars, virtual hosts, training.",
    subtypes: [
      "business-interview",
      "expert-interview",
      "testimonial",
      "executive-message",
      "talking-presenter",
      "ai-avatar",
      "virtual-host",
      "educational-presenter",
      "training-presentation",
    ],
    defaultModes: ["text-to-video", "image-to-video", "presentation-to-video", "clip-to-video"] as const,
    preferredAspectRatios: ["16:9", "9:16"] as const,
    typicalDurationSeconds: { min: 20, max: 900 },
    enginesHint: ["presenter/avatar", "TTS", "lip-sync", "PPTX import"],
    status: "in_development" as const,
  },
  {
    id: "product-project-demos",
    name: "Product and project demonstrations",
    description: "Software demos, app/website walkthroughs, product showcases, tutorials, screen-recording + narration workflows.",
    subtypes: [
      "software-demo",
      "app-walkthrough",
      "website-demo",
      "product-showcase",
      "project-presentation",
      "technical-demo",
      "tutorial",
      "step-by-step",
      "screen-recording-narration",
    ],
    defaultModes: ["clip-to-video", "product-image-marketing-video", "presentation-to-video", "image-sequence-to-video"] as const,
    preferredAspectRatios: ["16:9", "9:16"] as const,
    typicalDurationSeconds: { min: 30, max: 1200 },
    enginesHint: ["screen capture ingest", "TTS narration", "product I2V", "conventional assembly"],
    status: "in_development" as const,
  },
  {
    id: "marketing-advertising",
    name: "Marketing and advertising",
    description: "Commercials, brand films, social ads, product showcases, launch videos, real-estate marketing, CTA variations.",
    subtypes: [
      "commercial-ad",
      "product-marketing",
      "brand-film",
      "social-ad",
      "promotional-reel",
      "launch-video",
      "real-estate-marketing",
      "campaign-variation",
      "cta-ad",
    ],
    defaultModes: ["product-image-marketing-video", "text-to-video", "image-to-video", "long-video-repurposing"] as const,
    preferredAspectRatios: ["9:16", "1:1", "16:9", "4:5"] as const,
    typicalDurationSeconds: { min: 6, max: 120 },
    enginesHint: ["T2V/I2V", "product marketing storyboard", "TTS", "brand kit"],
    status: "in_development" as const,
  },
  {
    id: "documentary-educational",
    name: "Documentary and educational",
    description: "Documentaries, historical/scientific explainers, courses, corporate training, research-based storytelling.",
    subtypes: [
      "documentary",
      "historical-story",
      "educational-lesson",
      "scientific-explainer",
      "news-style-explainer",
      "corporate-training",
      "online-course",
      "instructional",
      "research-storytelling",
    ],
    defaultModes: ["text-to-video", "clip-to-video", "presentation-to-video", "image-sequence-to-video"] as const,
    preferredAspectRatios: ["16:9"] as const,
    typicalDurationSeconds: { min: 60, max: 3600 },
    enginesHint: ["research/fact-check", "multi-scene", "ASR captions", "conventional timeline"],
    status: "in_development" as const,
  },
  {
    id: "social-creator",
    name: "Social media and creator production",
    description: "Reels, Shorts, TikTok, YouTube long-form, vlogs, reactions, stories, vertical ads, highlight clips.",
    subtypes: [
      "instagram-reels",
      "youtube-shorts",
      "tiktok",
      "youtube-long-form",
      "vlog",
      "reaction",
      "creator-content",
      "stories",
      "vertical-ad",
      "highlight-clip",
    ],
    defaultModes: ["long-video-repurposing", "text-to-video", "image-to-video", "clip-to-video"] as const,
    preferredAspectRatios: ["9:16", "1:1", "16:9"] as const,
    typicalDurationSeconds: { min: 5, max: 1200 },
    enginesHint: ["highlight discovery", "platform formatting", "captions", "T2V/I2V shorts"],
    status: "in_development" as const,
  },
  {
    id: "custom-production",
    name: "Custom video production",
    description: "Describe any other legitimate production need; the intelligent planner builds an appropriate workflow.",
    subtypes: ["custom"],
    defaultModes: ["text-to-video", "image-to-video", "clip-to-video", "video-to-video"] as const,
    preferredAspectRatios: ["16:9", "9:16", "1:1"] as const,
    typicalDurationSeconds: { min: 5, max: 3600 },
    enginesHint: ["planner-driven engine selection"],
    status: "in_development" as const,
  },
] as const;

export type VideoProductionCategoryId = (typeof VIDEO_PRODUCTION_CATEGORIES)[number]["id"];

export function listVideoProductionCategories() {
  return VIDEO_PRODUCTION_CATEGORIES.map((category) => ({ ...category }));
}

export function getVideoProductionCategory(id: string) {
  return VIDEO_PRODUCTION_CATEGORIES.find((category) => category.id === id) ?? null;
}

export function listActiveVideoProductionCategories() {
  return VIDEO_PRODUCTION_CATEGORIES.filter((category) => category.status !== "deferred").map((category) => ({ ...category }));
}

export function productionCategoryStatusSummary() {
  const active = listActiveVideoProductionCategories();
  return {
    total: VIDEO_PRODUCTION_CATEGORIES.length,
    activeCount: active.length,
    deferredCount: VIDEO_PRODUCTION_CATEGORIES.length - active.length,
    note: "Eight categories are active for professional completion. Animation and cartoons are DEFERRED (code preserved). Conventional editing paths work; generative engines remain capability-gated.",
    categories: VIDEO_PRODUCTION_CATEGORIES.map((category) => ({
      id: category.id,
      name: category.name,
      status: category.status,
      defaultModes: [...category.defaultModes],
    })),
    activeCategories: active.map((category) => ({
      id: category.id,
      name: category.name,
      status: category.status,
      defaultModes: [...category.defaultModes],
    })),
  };
}
