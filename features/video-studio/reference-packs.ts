/**
 * Reusable production reference packs (character, speaker, presenter, product, brand).
 * Stored on the project (presenterSettings.referencePacks) — workspace asset IDs only.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ReferenceEntry = {
  id: string;
  name: string;
  notes: string;
  /** Optional workspace media library asset IDs (stills, logos, portraits, audio). */
  assetIds: string[];
};

export type LikenessConsent = {
  granted: boolean;
  notes: string;
  grantedAt: string | null;
};

export type ProductionReferencePacks = {
  characters: ReferenceEntry[];
  speakers: ReferenceEntry[];
  presenters: ReferenceEntry[];
  products: ReferenceEntry[];
  brands: ReferenceEntry[];
  likenessConsent: LikenessConsent;
};

export type CategoryPanelSettings = {
  /** Free-form notes shown in category panel (hooks, CTA, chapter thesis, etc.). */
  campaignObjective: string;
  targetPlatform: string;
  hookLine: string;
  callToAction: string;
  chapterOutline: string;
  speakerFormat: string;
  demoStepSummary: string;
  customRequirements: string;
};

export const EMPTY_REFERENCE_PACKS: ProductionReferencePacks = {
  characters: [],
  speakers: [],
  presenters: [],
  products: [],
  brands: [],
  likenessConsent: { granted: false, notes: "", grantedAt: null },
};

export const EMPTY_CATEGORY_PANEL_SETTINGS: CategoryPanelSettings = {
  campaignObjective: "",
  targetPlatform: "",
  hookLine: "",
  callToAction: "",
  chapterOutline: "",
  speakerFormat: "",
  demoStepSummary: "",
  customRequirements: "",
};

function optionalText(value: unknown, label: string, max: number) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const clean = value.trim();
  if (clean.length > max) throw new Error(`${label} cannot exceed ${max} characters.`);
  return clean;
}

function validateEntryList(raw: unknown, label: string, maxItems: number): ReferenceEntry[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > maxItems) throw new Error(`Add at most ${maxItems} ${label}.`);
  return raw.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error(`${label} ${index + 1} is invalid.`);
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim().slice(0, 80) : `ref-${index + 1}`;
    const name = optionalText(row.name, `${label} ${index + 1} name`, 120);
    if (!name) throw new Error(`${label} ${index + 1} needs a name.`);
    const notes = optionalText(row.notes, `${label} ${index + 1} notes`, 1000);
    const assetRaw = row.assetIds === undefined ? [] : row.assetIds;
    if (!Array.isArray(assetRaw) || assetRaw.length > 12) throw new Error(`${label} ${index + 1} supports at most 12 assets.`);
    const assetIds = [...new Set(assetRaw.map((assetId, assetIndex) => {
      if (typeof assetId !== "string" || !UUID_RE.test(assetId.trim())) {
        throw new Error(`${label} ${index + 1} asset ${assetIndex + 1} must be a workspace library ID.`);
      }
      return assetId.trim();
    }))];
    return { id, name, notes, assetIds };
  });
}

export function validateReferencePacks(raw: unknown): ProductionReferencePacks {
  if (raw === undefined || raw === null || raw === "") return { ...EMPTY_REFERENCE_PACKS, likenessConsent: { ...EMPTY_REFERENCE_PACKS.likenessConsent } };
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Reference packs must be an object.");
  const input = raw as Record<string, unknown>;
  const consentRaw = input.likenessConsent;
  let likenessConsent = { ...EMPTY_REFERENCE_PACKS.likenessConsent };
  if (consentRaw !== undefined && consentRaw !== null) {
    if (typeof consentRaw !== "object" || Array.isArray(consentRaw)) throw new Error("Likeness consent must be an object.");
    const consent = consentRaw as Record<string, unknown>;
    if (typeof consent.granted !== "boolean") throw new Error("Likeness consent granted flag is required.");
    likenessConsent = {
      granted: consent.granted,
      notes: optionalText(consent.notes, "Likeness consent notes", 1000),
      grantedAt: consent.granted
        ? (optionalText(consent.grantedAt, "Likeness consent time", 40) || new Date().toISOString())
        : null,
    };
  }
  return {
    characters: validateEntryList(input.characters, "character references", 20),
    speakers: validateEntryList(input.speakers, "speaker profiles", 20),
    presenters: validateEntryList(input.presenters, "presenter profiles", 12),
    products: validateEntryList(input.products, "product references", 20),
    brands: validateEntryList(input.brands, "brand references", 8),
    likenessConsent,
  };
}

export function validateCategoryPanelSettings(raw: unknown): CategoryPanelSettings {
  if (raw === undefined || raw === null || raw === "") return { ...EMPTY_CATEGORY_PANEL_SETTINGS };
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Category panel settings must be an object.");
  const input = raw as Record<string, unknown>;
  return {
    campaignObjective: optionalText(input.campaignObjective, "Campaign objective", 500),
    targetPlatform: optionalText(input.targetPlatform, "Target platform", 120),
    hookLine: optionalText(input.hookLine, "Hook line", 280),
    callToAction: optionalText(input.callToAction, "Call to action", 280),
    chapterOutline: optionalText(input.chapterOutline, "Chapter outline", 2000),
    speakerFormat: optionalText(input.speakerFormat, "Speaker format", 120),
    demoStepSummary: optionalText(input.demoStepSummary, "Demo step summary", 2000),
    customRequirements: optionalText(input.customRequirements, "Custom requirements", 2000),
  };
}

export function referencePackAssetIds(packs: ProductionReferencePacks): string[] {
  const ids = [
    ...packs.characters.flatMap((entry) => entry.assetIds),
    ...packs.speakers.flatMap((entry) => entry.assetIds),
    ...packs.presenters.flatMap((entry) => entry.assetIds),
    ...packs.products.flatMap((entry) => entry.assetIds),
    ...packs.brands.flatMap((entry) => entry.assetIds),
  ];
  return [...new Set(ids)];
}

export function emptyReferencePacks(): ProductionReferencePacks {
  return {
    characters: [],
    speakers: [],
    presenters: [],
    products: [],
    brands: [],
    likenessConsent: { granted: false, notes: "", grantedAt: null },
  };
}
