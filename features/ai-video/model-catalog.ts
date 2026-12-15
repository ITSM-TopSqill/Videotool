export type OpenWeightVideoModelRecord = {
  id: string;
  label: string;
  modes: Array<"TEXT_TO_VIDEO" | "IMAGE_TO_VIDEO" | "VIDEO_TO_VIDEO" | "VIDEO_ENHANCEMENT" | "FRAME_INTERP" | "UPSCALE">;
  license: string;
  commercialUse: "permitted-with-review" | "restricted" | "paid-api" | "unclear";
  codeLicenseNotes: string;
  weightLicenseNotes: string;
  requiredVramGb: string;
  requiredRamGb: string;
  supportedResolution: string;
  supportedDuration: string;
  inputs: string;
  outputs: string;
  testedQuality: string;
  deploymentRequirements: string;
  adapterIds: string[];
  preferredForIndependence: boolean;
};

/**
 * Commercially reviewable model catalog for independent Video Studio backends.
 * Recording a model here does not download weights or claim inference success.
 */
export function listIndependentVideoModelCatalog(): OpenWeightVideoModelRecord[] {
  return [
    {
      id: "wan-2.2-ti2v-5b",
      label: "Wan 2.2 TI2V-5B (first self-hosted experiment)",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      license: "Apache-2.0 family for Wan open releases — confirm exact TI2V-5B card",
      commercialUse: "permitted-with-review",
      codeLicenseNotes: "Use official Wan open-source code under reviewed terms; pin commit before production.",
      weightLicenseNotes: "Download only after MODEL_WEIGHT_DOWNLOAD_APPROVED; verify commercial-use on the checkpoint card.",
      requiredVramGb: "Target RTX A5000 24 GB with short clips + offload; escalate to 48 GB A40 only if OOM after approval",
      requiredRamGb: "32+ GB host RAM recommended",
      supportedResolution: "Start 480p–720p on A5000; higher unresolved until measured",
      supportedDuration: "2–5s acceptance clips first",
      inputs: "Text prompt; image+text for I2V",
      outputs: "Owned-worker MP4 (not third-party hosted APIs)",
      testedQuality: "Standalone Secure A40 pilot executed T2V+I2V (~2s, frame_num=49). Technical MP4 OK. Professional quality NOT verified. In-app E2E open. See wan-a40-pilot-AUDIT.json.",
      deploymentRequirements: "Prefer Secure L40; A40 was a separately authorized pilot when L40 stock was NONE. A5000 blocked on host RAM. OWNED_INFERENCE_WORKER_URL. Forbid fal/RunPod public gen endpoints as substitutes.",
      adapterIds: ["owned-wan-worker", "wan21-local", "owned-inference-worker"],
      preferredForIndependence: true,
    },
    {
      id: "wan-2.1-t2v-i2v",
      label: "Wan 2.1 Text-to-Video & Image-to-Video (broader family)",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      license: "Apache-2.0 (confirm checkpoint card)",
      commercialUse: "permitted-with-review",
      codeLicenseNotes: "Apache-2.0 repository terms for Wan open releases commonly cited; re-verify on adopt.",
      weightLicenseNotes: "Use the exact Hugging Face / official card for the chosen checkpoint before production.",
      requiredVramGb: "16–40+ depending on variant (1.3B lighter; 14B heavy)",
      requiredRamGb: "32+ GB host recommended",
      supportedResolution: "Typically 480p–720p class local; higher needs more VRAM",
      supportedDuration: "Short clips (~2–5s common local); longer via orchestration",
      inputs: "Text prompt; I2V start image + prompt",
      outputs: "Generated MP4 / frames with motion",
      testedQuality: "Not tested in this workspace (no weights/GPU). Public demos show strong motion; not claimed here.",
      deploymentRequirements: "CUDA GPU host, PyTorch stack, WAN21_HOME, weight download approval",
      adapterIds: ["wan21-local"],
      preferredForIndependence: true,
    },
    {
      id: "cogvideox-2b",
      label: "CogVideoX-2B",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      license: "Apache-2.0 for 2B path (verify)",
      commercialUse: "permitted-with-review",
      codeLicenseNotes: "THUDM CogVideoX 2B commonly Apache-2.0; larger 5B needs separate review.",
      weightLicenseNotes: "Confirm 2B weight card; do not assume 5B terms match.",
      requiredVramGb: "~18–24 GB class",
      requiredRamGb: "32+ GB",
      supportedResolution: "Short-form research resolutions",
      supportedDuration: "Short clips",
      inputs: "Text; I2V variants with image conditioning",
      outputs: "Generated video",
      testedQuality: "Not tested here.",
      deploymentRequirements: "GPU VM + approved weight download; optional research entry before Wan 14B",
      adapterIds: ["wan21-local"],
      preferredForIndependence: true,
    },
    {
      id: "ltx-video",
      label: "LTX-Video",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      license: "Review required (not default production)",
      commercialUse: "unclear",
      codeLicenseNotes: "Must pass separate commercial counsel review before production.",
      weightLicenseNotes: "Do not ship until weight terms cleared.",
      requiredVramGb: "High (model-dependent)",
      requiredRamGb: "32+ GB",
      supportedResolution: "Competitive short-form",
      supportedDuration: "Short to medium with orchestration",
      inputs: "Text / image conditioning",
      outputs: "Generated video; some AV variants exist upstream",
      testedQuality: "Not tested here.",
      deploymentRequirements: "Legal sign-off + GPU",
      adapterIds: [],
      preferredForIndependence: false,
    },
    {
      id: "fal-minimax-h3-turbo-hosted",
      label: "fal.ai MiniMax H3 Max Turbo (default budget adapter)",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      license: "Commercial API + upstream terms",
      commercialUse: "paid-api",
      codeLicenseNotes: "HTTP adapter only; not owned weights.",
      weightLicenseNotes: "Hosted; no local weights.",
      requiredVramGb: "N/A",
      requiredRamGb: "N/A",
      supportedResolution: "480P/768P/1080P (default 768P)",
      supportedDuration: "2–15s; billed per generated second",
      inputs: "Prompt; image_url for I2V",
      outputs: "Hosted MP4",
      testedQuality: "Adapter request shaping unit-tested; live quality not run (no spend).",
      deploymentRequirements: "FAL_KEY + VIDEO_AI_PROVIDER_APPROVED; estimate is indicative and no app-enforced provider spend cap is currently implemented",
      adapterIds: ["fal-minimax-h3-turbo"],
      preferredForIndependence: false,
    },
    {
      id: "runway-gen4",
      label: "Runway Developer gen4.x (optional adapter)",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO"],
      license: "Commercial API",
      commercialUse: "paid-api",
      codeLicenseNotes: "Optional bridge only.",
      weightLicenseNotes: "Hosted.",
      requiredVramGb: "N/A",
      requiredRamGb: "N/A",
      supportedResolution: "API ratios",
      supportedDuration: "API capped (~10s typical)",
      inputs: "Text; prompt image; video URI for V2V",
      outputs: "Hosted MP4",
      testedQuality: "Adapter unit-tested with mocks; no live inference.",
      deploymentRequirements: "RUNWAY_API_KEY + approval",
      adapterIds: ["runway-dev"],
      preferredForIndependence: false,
    },
    {
      id: "real-esrgan-style-upscale",
      label: "Open upscalers (Real-ESRGAN-class) for enhancement",
      modes: ["VIDEO_ENHANCEMENT", "UPSCALE"],
      license: "BSD/Apache variants common — verify exact package",
      commercialUse: "permitted-with-review",
      codeLicenseNotes: "Prefer permissively licensed forks; review training-data claims.",
      weightLicenseNotes: "Weight card review required before production.",
      requiredVramGb: "4–12+ GB typical",
      requiredRamGb: "16+ GB",
      supportedResolution: "2x/4x upscale of frames",
      supportedDuration: "Frame-by-frame; long videos need chunking",
      inputs: "Video frames / images",
      outputs: "Upscaled frames → mux",
      testedQuality: "Not loaded. Conventional FFmpeg scale is the current verified fallback.",
      deploymentRequirements: "GPU worker + weight approval; keep FFmpeg scale as fallback",
      adapterIds: [],
      preferredForIndependence: true,
    },
    {
      id: "rife-style-interpolation",
      label: "Open frame interpolation (RIFE-class)",
      modes: ["FRAME_INTERP", "VIDEO_ENHANCEMENT"],
      license: "MIT/Apache common — verify package",
      commercialUse: "permitted-with-review",
      codeLicenseNotes: "Confirm chosen implementation license.",
      weightLicenseNotes: "Weight approval required.",
      requiredVramGb: "4–12 GB",
      requiredRamGb: "16+ GB",
      supportedResolution: "Matches source; generates in-between frames",
      supportedDuration: "Chunked processing for long clips",
      inputs: "Video",
      outputs: "Higher-FPS video",
      testedQuality: "Not loaded. Conventional FFmpeg minterpolate is the verified fallback.",
      deploymentRequirements: "GPU + weights; FFmpeg minterpolate remains conventional fallback",
      adapterIds: [],
      preferredForIndependence: true,
    },
  ];
}

export function preferredIndependentBackbones() {
  return listIndependentVideoModelCatalog().filter((model) => model.preferredForIndependence && model.commercialUse === "permitted-with-review");
}
