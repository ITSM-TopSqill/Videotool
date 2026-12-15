import type { VideoProjectInput } from "./service";

export type WorkspaceBrandKitSource = {
  id: string;
  name: string;
  description: string;
  audience: string;
  voice: string;
};

/**
 * Applies a workspace brand onto video branding and voice style settings.
 * Does not invent colors or logos; logo must still be chosen from the media library.
 */
export function applyWorkspaceBrandKit(
  project: Pick<VideoProjectInput, "audience" | "voiceoverSettings" | "brandingSettings" | "presenterSettings">,
  brand: WorkspaceBrandKitSource,
  options?: { enableBranding?: boolean; primaryColor?: string },
): Pick<VideoProjectInput, "audience" | "voiceoverSettings" | "brandingSettings" | "presenterSettings"> {
  const name = brand.name.trim();
  if (!name) throw new Error("Choose a workspace brand with a name.");
  const primaryColor = options?.primaryColor?.trim() || project.brandingSettings.primaryColor || "#4f46e5";
  if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor)) throw new Error("Brand primary color must be a #RRGGBB value.");
  return {
    audience: brand.audience.trim() || project.audience,
    voiceoverSettings: {
      ...project.voiceoverSettings,
      style: brand.voice.trim() || project.voiceoverSettings.style,
    },
    brandingSettings: {
      enabled: options?.enableBranding ?? true,
      brandName: name.slice(0, 120),
      primaryColor,
      logoReference: project.brandingSettings.logoReference,
    },
    presenterSettings: {
      ...project.presenterSettings,
      description: brand.description.trim()
        ? `${brand.description.trim().slice(0, 400)}${project.presenterSettings.description ? ` · ${project.presenterSettings.description}` : ""}`.slice(0, 500)
        : project.presenterSettings.description,
    },
  };
}
