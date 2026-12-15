import type { VideoProductionCategoryId } from "./production-categories";

export type SceneBeatTemplate = {
  title: string;
  narrationHint: string;
  visualHint: string;
  modeHint?: string;
};

/** Category-specific storyboard skeletons — editable plans, not AI media. */
export function getCategorySceneBeats(
  categoryId: VideoProductionCategoryId,
  description: string,
): SceneBeatTemplate[] {
  const subject = description.slice(0, 120).replace(/\s+/g, " ").trim();
  switch (categoryId) {
    case "cinematic-movie":
      return [
        { title: "Opening establish", narrationHint: `Open on the world of: ${subject}`, visualHint: "Wide establishing shot, natural light, slow camera move, identifiable environment." },
        { title: "Character / conflict", narrationHint: "Introduce the central subject and the tension of the scene.", visualHint: "Medium shot with clear subject identity; motivated camera; continuous action." },
        { title: "Turning beat", narrationHint: "Escalate or reveal the key story turn.", visualHint: "Closer framing, stronger motion, coherent lighting continuity from prior scene." },
        { title: "Resolution / sting", narrationHint: "Land the emotional or narrative close.", visualHint: "Final composition with lingering motion; title-safe framing for credits/CTA if needed." },
      ];
    case "animation-cartoons":
      return [
        { title: "Style lock", narrationHint: `Establish the animated world for: ${subject}`, visualHint: "Consistent character design, flat or stylized palette, readable silhouettes." },
        { title: "Action beat", narrationHint: "Show the primary animated action or gag.", visualHint: "Exaggerated motion, hold character identity, avoid morphing limbs." },
        { title: "Reaction / dialogue", narrationHint: "Character reaction or simple dialogue line.", visualHint: "Face readable; mouth shapes planned for later lip-sync if enabled." },
        { title: "Tag ending", narrationHint: "End on a clear animated punchline or logo lockup.", visualHint: "Stable end frame with brand/logo safe area." },
      ];
    case "podcasts-conversations":
      return [
        { title: "Cold open", narrationHint: "Hook line from the conversation topic.", visualHint: "Host A A-cam; waveform or subtle background motion; lower-third title." },
        { title: "Host A point", narrationHint: "Primary host states the first key idea.", visualHint: "Single-speaker framing; clean audio-first composition." },
        { title: "Host B / guest", narrationHint: "Second speaker responds or challenges.", visualHint: "Cut to B-cam or split; preserve speaker identity." },
        { title: "Highlight clip", narrationHint: "Pull the quotable moment for social cuts.", visualHint: "Tight framing, captions-ready, vertical-safe optional crop." },
        { title: "Outro", narrationHint: "Thanks, next episode tease, subscribe CTA.", visualHint: "Wide two-shot or end card with logos." },
      ];
    case "interviews-presenters":
      return [
        { title: "Presenter intro", narrationHint: `Introduce the speaker for: ${subject}`, visualHint: "Talking-head or avatar framing; eye-line to camera; brand backdrop." },
        { title: "Key message 1", narrationHint: "Deliver the first business or expert point.", visualHint: "Stable presenter identity; optional B-roll placeholders." },
        { title: "Key message 2", narrationHint: "Support with example or proof point.", visualHint: "Cutaway to product/slide still if available; return to presenter." },
        { title: "Close / CTA", narrationHint: "Summarize and invite next action.", visualHint: "Presenter hold + lower-third contact/CTA." },
      ];
    case "product-project-demos":
      return [
        { title: "Problem setup", narrationHint: "State the user problem the product solves.", visualHint: "Product hero still or UI overview; readable labels." },
        { title: "Step 1", narrationHint: "First concrete demonstration step.", visualHint: "Screen or product angle; cursor/hand motion if screen capture; preserve UI clarity." },
        { title: "Step 2", narrationHint: "Second demonstration step with outcome.", visualHint: "Continue identity of the same product/UI; no scene collapse." },
        { title: "Result + CTA", narrationHint: "Show the successful result and call to action.", visualHint: "Before/after or success state; CTA overlay safe area." },
      ];
    case "marketing-advertising":
      return [
        { title: "Hook (0–3s)", narrationHint: "Stop-scroll hook tied to the offer.", visualHint: "High-contrast opening frame; product visible immediately; platform-safe crop." },
        { title: "Benefit", narrationHint: "State the primary benefit clearly.", visualHint: "Product in use; brand colors; readable short text." },
        { title: "Proof", narrationHint: "Show social proof, feature, or demo flash.", visualHint: "Keep product identity consistent; avoid morphing logos." },
        { title: "CTA end card", narrationHint: "Clear call to action and brand lockup.", visualHint: "Logo, offer, CTA button-safe area; hold 1–2s." },
      ];
    case "documentary-educational":
      return [
        { title: "Thesis", narrationHint: `State the learning or documentary thesis: ${subject}`, visualHint: "Title card + establishing visual; readable graphics." },
        { title: "Evidence A", narrationHint: "First fact, example, or archival beat.", visualHint: "Supporting still/clip with caption; paced for comprehension." },
        { title: "Evidence B", narrationHint: "Second supporting beat or counterpoint.", visualHint: "Visual continuity; honest sourcing note in narration if needed." },
        { title: "Synthesis", narrationHint: "Teach the takeaway clearly.", visualHint: "Summary graphic or presenter; end with recall cue." },
      ];
    case "social-creator":
      return [
        { title: "Hook", narrationHint: "First-line hook for vertical feed.", visualHint: "9:16 safe; face or product in upper third; captions large." },
        { title: "Value beat", narrationHint: "Deliver the tip, punchline, or demo quickly.", visualHint: "Fast cuts OK; keep subject identity; text overlays within safe margins." },
        { title: "Payoff", narrationHint: "Reveal result or punchline.", visualHint: "Clear climax frame; audio peak aligned." },
        { title: "Loop / CTA", narrationHint: "Ask follow, save, or visit link.", visualHint: "End card friendly to loop; CTA readable on mobile." },
      ];
    case "custom-production":
    default:
      return [
        { title: "Setup", narrationHint: `Define the opening for: ${subject}`, visualHint: "Clear subject, intended style, continuous motion." },
        { title: "Development", narrationHint: "Develop the core idea with concrete visuals.", visualHint: "Meaningful action across the beat; no static masquerade." },
        { title: "Climax", narrationHint: "Peak moment of the custom brief.", visualHint: "Highest visual energy; preserve continuity." },
        { title: "Close", narrationHint: "Resolve and optional CTA.", visualHint: "Clean ending composition; brand-safe if needed." },
      ];
  }
}

export function categoryVisualStyle(categoryId: VideoProductionCategoryId, description: string): string {
  if (/minimal|clean/i.test(description)) return "Clean and minimal";
  switch (categoryId) {
    case "animation-cartoons":
      return "Animated";
    case "documentary-educational":
      return "Documentary";
    case "marketing-advertising":
    case "social-creator":
      return "Energetic";
    case "podcasts-conversations":
    case "interviews-presenters":
      return "Corporate polished";
    case "product-project-demos":
      return "Clean and minimal";
    default:
      return "Cinematic";
  }
}

export function categoryPurpose(categoryId: VideoProductionCategoryId, description: string, audienceHint?: string): string {
  if (audienceHint?.trim()) return audienceHint.trim().slice(0, 100);
  switch (categoryId) {
    case "cinematic-movie":
      return "Cinematic storytelling";
    case "animation-cartoons":
      return "Animated storytelling / explainer";
    case "podcasts-conversations":
      return "Conversation / podcast distribution";
    case "interviews-presenters":
      return "Presenter-led communication";
    case "product-project-demos":
      return "Product education";
    case "marketing-advertising":
      return /cta|launch|promo|ad/i.test(description) ? "Promotional campaign" : "Brand awareness";
    case "documentary-educational":
      return "Training / education";
    case "social-creator":
      return "Creator / social growth";
    default:
      return "Custom production";
  }
}

export function categoryCharacters(categoryId: VideoProductionCategoryId): string[] {
  switch (categoryId) {
    case "podcasts-conversations":
      return ["Host A", "Host B / guest"];
    case "interviews-presenters":
      return ["Primary presenter", "Optional interviewer"];
    case "animation-cartoons":
      return ["Lead animated character", "Supporting character (optional)"];
    case "product-project-demos":
      return ["Narrator", "On-screen product/UI"];
    case "marketing-advertising":
      return ["Brand / product hero", "Optional talent"];
    default:
      return ["Primary subject"];
  }
}

export function categoryAudioRequirements(categoryId: VideoProductionCategoryId): string[] {
  switch (categoryId) {
    case "podcasts-conversations":
      return ["Multi-speaker dialogue mix", "Noise floor control", "Optional bed music under talk"];
    case "interviews-presenters":
      return ["Presenter VO or live dialogue", "Room tone", "Optional soft bed"];
    case "product-project-demos":
      return ["Step-by-step narration", "UI sound optional", "Bed music ducked under VO"];
    case "marketing-advertising":
      return ["Punchy VO or text-led", "Bed music with hit on CTA", "Loudness for social"];
    case "documentary-educational":
      return ["Clear instructional VO", "Sparse underscore", "Silence for reading graphics"];
    case "animation-cartoons":
      return ["Character VO / SFX", "Music bed matching style"];
    case "cinematic-movie":
      return ["Diegetic ambience", "Score cues", "Dialogue when scripted"];
    case "social-creator":
      return ["Hook audio in first second", "Captions-first mix", "Trending-safe bed optional"];
    default:
      return ["Clear voiceover or dialogue when speech is required", "Room tone / ambience as needed"];
  }
}

export function categoryRequiredAssets(categoryId: VideoProductionCategoryId): string[] {
  switch (categoryId) {
    case "product-project-demos":
      return ["Screen recording or product photos", "Logo / brand kit", "Optional cursor highlight assets"];
    case "marketing-advertising":
      return ["Product stills (multiple angles)", "Logo / brand kit", "CTA copy"];
    case "podcasts-conversations":
      return ["Source audio or recorded conversation", "Host portraits", "Show artwork"];
    case "interviews-presenters":
      return ["Presenter portrait or avatar reference", "Script", "Optional slide stills"];
    case "animation-cartoons":
      return ["Character reference sheets", "Style frames", "Optional voice samples"];
    case "documentary-educational":
      return ["Reference stills / b-roll", "Fact-check notes", "Optional presenter"];
    case "social-creator":
      return ["Hook still or clip", "Caption style guide", "CTA destination"];
    case "cinematic-movie":
      return ["Optional location / talent refs", "Moodboard", "Score references"];
    default:
      return ["Optional reference stills", "Brand kit if applicable"];
  }
}
