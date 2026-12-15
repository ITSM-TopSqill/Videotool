/**
 * When true, the dashboard shell and Video Studio chrome focus on
 * Create → Generate video. Other modules remain in the codebase but are
 * hidden from the app rail and non-essential Video Studio nav.
 */
export const VIDEO_PRODUCT_FOCUS = true;

/** Create hub modes kept for the video-first path (prompt / script / images / video). */
export const VIDEO_FOCUS_HUB_MODES = ["text", "script", "images", "video"] as const;

/** Video Studio left-panel sections exposed under simplified chrome. */
export const VIDEO_FOCUS_STUDIO_NAV = [
  "modes",
  "projects",
  "storyboard",
  "export",
  "jobs",
  "libraries",
] as const;
