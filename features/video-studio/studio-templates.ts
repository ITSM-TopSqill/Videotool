/**
 * Original Universal AI Studio inspire templates (not third-party IP).
 * Using a template seeds project fields; user still Prepare → Save → Export.
 */

export type StudioTemplateCategoryId =
  | "marketing"
  | "film"
  | "ugc"
  | "explainer"
  | "real-estate"
  | "product"
  | "education";

export type StudioTemplate = {
  id: string;
  categoryId: StudioTemplateCategoryId;
  title: string;
  blurb: string;
  modality: "video" | "image" | "audio";
  creationMode: "text-to-video" | "image-to-video" | "script-to-video" | "video-to-video";
  titleSeed: string;
  briefSeed: string;
  scriptSeed?: string;
  aspectRatio: string;
  durationSeconds: number;
  visualStyle: string;
  accent: string;
};

export const STUDIO_TEMPLATE_CATEGORIES: Array<{ id: StudioTemplateCategoryId; label: string; description: string }> = [
  { id: "marketing", label: "Marketing and Advertising", description: "Campaign clips, product shots, and brand visuals." },
  { id: "film", label: "Film & Stories", description: "Short narrative beats and cinematic social cuts." },
  { id: "ugc", label: "UGC", description: "Creator-style testimonials and handheld energy." },
  { id: "explainer", label: "Explainer", description: "Clear teaching beats with captions-first pacing." },
  { id: "real-estate", label: "Real Estate", description: "Property tours, amenities, and CTA closers." },
  { id: "product", label: "Product", description: "Hero shots, features, and offer end-cards." },
  { id: "education", label: "Education", description: "Lesson intros, steps, and recap cards." },
];

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "mkt-brand-reel",
    categoryId: "marketing",
    title: "Brand awareness reel",
    blurb: "Hook → proof → CTA for social.",
    modality: "video",
    creationMode: "text-to-video",
    titleSeed: "Brand awareness reel",
    briefSeed: "A polished vertical brand reel: strong opening hook, two proof beats, and a clear call to action. Keep text large and title-safe.",
    aspectRatio: "9:16",
    durationSeconds: 30,
    visualStyle: "Clean and minimal",
    accent: "#14b8a6",
  },
  {
    id: "mkt-offer-spot",
    categoryId: "marketing",
    title: "Limited offer spot",
    blurb: "Urgency-led 20s promo.",
    modality: "video",
    creationMode: "text-to-video",
    titleSeed: "Limited offer spot",
    briefSeed: "Promote a limited-time offer with benefit-first copy, price clarity, and a final urgency card.",
    aspectRatio: "1:1",
    durationSeconds: 20,
    visualStyle: "Energetic",
    accent: "#f59e0b",
  },
  {
    id: "film-cold-open",
    categoryId: "film",
    title: "Story cold open",
    blurb: "Cinematic mood + question.",
    modality: "video",
    creationMode: "text-to-video",
    titleSeed: "Story cold open",
    briefSeed: "A cinematic cold open that establishes mood, introduces a question, and lands on a title card.",
    scriptSeed: "Night. A quiet street. Someone waits. What happens next changes everything.",
    aspectRatio: "16:9",
    durationSeconds: 45,
    visualStyle: "Cinematic",
    accent: "#64748b",
  },
  {
    id: "ugc-testimonial",
    categoryId: "ugc",
    title: "UGC testimonial",
    blurb: "Talking-head style social proof.",
    modality: "video",
    creationMode: "text-to-video",
    titleSeed: "UGC testimonial",
    briefSeed: "Creator-style testimonial: problem, discovery, result. Casual tone with bold captions.",
    aspectRatio: "9:16",
    durationSeconds: 35,
    visualStyle: "Documentary",
    accent: "#22d3ee",
  },
  {
    id: "exp-how-to",
    categoryId: "explainer",
    title: "How-to explainer",
    blurb: "Three clear steps.",
    modality: "video",
    creationMode: "script-to-video",
    titleSeed: "How-to explainer",
    briefSeed: "Teach one skill in three steps with on-screen titles and a short recap.",
    scriptSeed: "Step 1: Set the goal.\nStep 2: Show the method.\nStep 3: Prove the result.\nRecap and CTA.",
    aspectRatio: "16:9",
    durationSeconds: 60,
    visualStyle: "Corporate polished",
    accent: "#38bdf8",
  },
  {
    id: "re-prestige-tour",
    categoryId: "real-estate",
    title: "Prestige property tour",
    blurb: "Exterior → interiors → CTA.",
    modality: "video",
    creationMode: "text-to-video",
    titleSeed: "Prestige property tour",
    briefSeed: "Highly professional real-estate video: exterior hero, living spaces, amenities, neighborhood, and a clear enquiry CTA. Full HD vertical or landscape.",
    aspectRatio: "9:16",
    durationSeconds: 90,
    visualStyle: "Cinematic",
    accent: "#a78bfa",
  },
  {
    id: "prod-hero",
    categoryId: "product",
    title: "Product hero demo",
    blurb: "Feature beats + pack shot.",
    modality: "video",
    creationMode: "image-to-video",
    titleSeed: "Product hero demo",
    briefSeed: "Product hero sequence: pack shot, three feature beats, lifestyle close, and offer end-card. Prefer uploaded product stills.",
    aspectRatio: "1:1",
    durationSeconds: 30,
    visualStyle: "Clean and minimal",
    accent: "#34d399",
  },
  {
    id: "edu-lesson-intro",
    categoryId: "education",
    title: "Lesson intro",
    blurb: "Learning objective + outline.",
    modality: "video",
    creationMode: "script-to-video",
    titleSeed: "Lesson intro",
    briefSeed: "Education intro: learning objective, agenda outline, and motivation to continue.",
    scriptSeed: "Today you will learn one skill.\nHere is the agenda.\nStay to the end for the practice tip.",
    aspectRatio: "16:9",
    durationSeconds: 40,
    visualStyle: "Editorial",
    accent: "#fb7185",
  },
];

export function templatesForCategory(categoryId: StudioTemplateCategoryId): StudioTemplate[] {
  return STUDIO_TEMPLATES.filter((item) => item.categoryId === categoryId);
}
