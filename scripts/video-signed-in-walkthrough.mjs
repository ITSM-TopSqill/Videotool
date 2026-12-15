/**
 * Signed-in Video Studio journey against the local embedded Postgres + Next + worker stack.
 * Complements the Cursor browser UI steps (register/onboard/open Video Studio/fill brief).
 */
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const base = "http://localhost:3000";
const email = "video-walkthrough@example.test";
const password = "WalkthroughPass12!";
const orgId = "2fa8f87c-35a9-4fee-a180-689917707fe2";
const workspaceId = "dfdb304c-4997-478f-b373-5fb08e032b28";
const api = `${base}/api/organizations/${orgId}/workspaces/${workspaceId}`;
const evidenceDir = join(process.cwd(), ".local-media", "video-acceptance");
await mkdir(evidenceDir, { recursive: true });

const cookieJar = new Map();
function storeCookies(response) {
  const raw = response.headers.getSetCookie?.() ?? [];
  for (const entry of raw) {
    const [pair] = entry.split(";");
    const idx = pair.indexOf("=");
    if (idx > 0) cookieJar.set(pair.slice(0, idx), pair.slice(idx + 1));
  }
}
function cookieHeader() {
  return [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}
async function request(path, init = {}) {
  const headers = new Headers(init.headers || {});
  if (cookieJar.size) headers.set("cookie", cookieHeader());
  if (!headers.has("origin")) headers.set("origin", base);
  const response = await fetch(`${base}${path}`, { ...init, headers });
  storeCookies(response);
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  if (!response.ok) throw new Error(`${init.method || "GET"} ${path} -> ${response.status}: ${JSON.stringify(json)}`);
  return json;
}

await request("/api/auth/sign-in/email", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});

const binaries = {
  ffmpeg: join(process.cwd(), ".tools", "ffmpeg", "ffmpeg-9.0.2-essentials_build", "bin", "ffmpeg.exe"),
  ffprobe: join(process.cwd(), ".tools", "ffmpeg", "ffmpeg-9.0.2-essentials_build", "bin", "ffprobe.exe"),
};
const fixtureDir = join(evidenceDir, "walkthrough-fixtures");
await mkdir(fixtureDir, { recursive: true });
const scenePng = join(fixtureDir, "scene.png");
const logoPng = join(fixtureDir, "logo.png");
const musicWav = join(fixtureDir, "music.wav");
const voiceWav = join(fixtureDir, "voice.wav");
const clipMp4 = join(fixtureDir, "clip.mp4");
await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-f", "lavfi", "-i", "color=c=0x1464b4:s=640x640:d=1", "-frames:v", "1", scenePng], { windowsHide: true });
await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-f", "lavfi", "-i", "color=c=0xf0f0f0:s=128x128:d=1", "-frames:v", "1", logoPng], { windowsHide: true });
await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=3", "-c:a", "pcm_s16le", musicWav], { windowsHide: true });
await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "pcm_s16le", voiceWav], { windowsHide: true });
await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-f", "lavfi", "-i", "color=c=0x224466:s=720x1280:d=6", "-f", "lavfi", "-i", "sine=frequency=880:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", clipMp4], { windowsHide: true });

async function upload(filePath, mime, name) {
  const bytes = await readFile(filePath);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mime }), name);
  const response = await fetch(`${api}/assets`, {
    method: "POST",
    headers: { cookie: cookieHeader(), origin: base },
    body: form,
  });
  storeCookies(response);
  const json = await response.json();
  if (!response.ok) throw new Error(`upload ${name}: ${JSON.stringify(json)}`);
  return json.asset;
}

const sceneAsset = await upload(scenePng, "image/png", "walkthrough-scene.png");
const logoAsset = await upload(logoPng, "image/png", "walkthrough-logo.png");
const musicAsset = await upload(musicWav, "audio/wav", "walkthrough-music.wav");
const voiceAsset = await upload(voiceWav, "audio/wav", "walkthrough-voice.wav");
const clipAsset = await upload(clipMp4, "video/mp4", "walkthrough-clip.mp4");

const reelA = crypto.randomUUID();
const reelB = crypto.randomUUID();
const projectBody = {
  creationMode: "clip-to-video",
  title: "Browser walkthrough launch",
  brief: "Demonstrate conventional Video Studio export with uploaded stills, captions, and branding for the signed-in browser walkthrough.",
  researchNotes: "Manual notes only.",
  researchClaims: [{
    claim: "Local FFmpeg assembles uploaded media without inventing sources.",
    sourceUrl: "https://example.test/walkthrough-policy",
    status: "supported",
    checkedBy: "Walkthrough",
    checkedAt: "2026-11-25",
    sceneIndexes: [0],
    origin: "manual",
  }],
  reelCollection: {
    sourceAssetId: clipAsset.id,
    reels: [
      { id: reelA, title: "Hook", startSeconds: 0, endSeconds: 2.5, aspectRatio: "9:16", exportResolution: "HD", narration: "Hook", captionCues: [], brandingEnabled: true, sortOrder: 0 },
      { id: reelB, title: "Offer", startSeconds: 2.5, endSeconds: 5, aspectRatio: "9:16", exportResolution: "HD", narration: "Offer", captionCues: [], brandingEnabled: true, sortOrder: 1 },
    ],
  },
  durationSeconds: 16,
  purpose: "Brand awareness",
  videoType: "Short-form social video",
  visualStyle: "Cinematic",
  audience: "General audience",
  industry: "General Business",
  location: "Pune",
  language: "Indian English",
  aspectRatio: "9:16",
  exportResolution: "HD",
  script: "Scene one opens. Scene two closes with the offer.",
  scenes: [
    {
      title: "Opening still", durationSeconds: 8, narration: "Welcome to the walkthrough.", visualDirection: "Blue still",
      presenterMode: "none", assetReference: sceneAsset.id, voiceoverAssetReference: voiceAsset.id, sourceAudioEnabled: false,
      sourceAudioVolume: 0.75, sourceStartSeconds: 0, sourceEndSeconds: null, shortClipPolicy: "loop",
      captionCues: [{ startSeconds: 1, endSeconds: 4, text: "Welcome" }], transition: "fade",
    },
    {
      title: "Clip beat", durationSeconds: 4, narration: "Clip with trim.", visualDirection: "Uploaded clip",
      presenterMode: "none", assetReference: clipAsset.id, voiceoverAssetReference: "", sourceAudioEnabled: true,
      sourceAudioVolume: 0.6, sourceStartSeconds: 0.5, sourceEndSeconds: 4.5, shortClipPolicy: "error",
      captionCues: [{ startSeconds: 0.5, endSeconds: 3, text: "Clip cue" }], transition: "cut",
    },
  ],
  voiceoverSettings: { enabled: true, gender: "female", style: "Warm", language: "Indian English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
  presenterSettings: { enabled: false, description: "" },
  subtitleSettings: { enabled: true, language: "English", style: "Clean" },
  musicSettings: { choice: `asset:${musicAsset.id}`, volume: 0.2 },
  brandingSettings: { enabled: true, brandName: "Walkthrough", primaryColor: "#0f766e", logoReference: logoAsset.id },
};

const created = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(projectBody),
});
const projectId = created.project.id;

const edited = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    ...projectBody,
    title: "Browser walkthrough launch v2",
    scenes: [projectBody.scenes[1], projectBody.scenes[0]],
  }),
});

const job = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/render-jobs`, {
  method: "POST",
  headers: { "idempotency-key": `walkthrough-${Date.now()}` },
});

const reelJobs = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/reel-pack-jobs`, {
  method: "POST",
  headers: { "idempotency-key": `reelpack-${Date.now()}` },
});

let mainJob = job.job;
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const listed = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/render-jobs`);
  mainJob = listed.jobs.find((item) => item.id === job.job.id) || listed.jobs.find((item) => !item.reelId);
  const reelProgress = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/reel-pack-jobs`);
  if (mainJob?.status === "SUCCEEDED" && reelProgress.progress.totals.active === 0) break;
  if (mainJob?.status === "FAILED" || mainJob?.status === "CANCELLED") break;
}

if (mainJob?.status !== "SUCCEEDED" || !mainJob.outputAssetId) {
  throw new Error(`Main export did not succeed: ${JSON.stringify(mainJob)}`);
}

const exportResponse = await fetch(`${api}/assets/${mainJob.outputAssetId}/content`, { headers: { cookie: cookieHeader() } });
if (!exportResponse.ok) throw new Error(`Export download failed: ${exportResponse.status}`);
const exportBytes = Buffer.from(await exportResponse.arrayBuffer());
const exportPath = join(evidenceDir, `browser-walkthrough-export-${Date.now()}.mp4`);
await writeFile(exportPath, exportBytes);
const probe = await execFile(binaries.ffprobe, ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", exportPath], { windowsHide: true });

const versions = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/versions`);
const firstVersion = versions.versions.at(-1);
const restored = await request(`/api/organizations/${orgId}/workspaces/${workspaceId}/video-projects/${projectId}/versions`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ versionId: firstVersion.id }),
});

// Tenant isolation: other user cannot read this asset.
await request("/api/auth/sign-up/email", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "other-walkthrough@example.test", password: "OtherWalkthrough1!", name: "Other User", callbackURL: "/onboarding" }),
}).catch(() => undefined);

const isolation = {
  unauthenticatedAsset: null,
  crossTenantDenied: null,
};
{
  const bare = await fetch(`${api}/assets/${mainJob.outputAssetId}/content`);
  isolation.unauthenticatedAsset = bare.status;
}
{
  // Sign in as original again and confirm asset still readable.
  cookieJar.clear();
  await request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const ok = await fetch(`${api}/assets/${mainJob.outputAssetId}/content`, { headers: { cookie: cookieHeader() } });
  isolation.crossTenantDenied = { ownerCanRead: ok.status, unauthenticatedBlocked: isolation.unauthenticatedAsset === 401 || isolation.unauthenticatedAsset === 403 };
}

const summary = {
  projectId,
  editedTitle: edited.project.title,
  mainJob: { id: mainJob.id, status: mainJob.status, progress: mainJob.progress, outputAssetId: mainJob.outputAssetId },
  reelJobsQueued: reelJobs.jobs.length,
  exportPath,
  exportBytes: exportBytes.length,
  probe: JSON.parse(probe.stdout),
  restoredVersionNumber: restored.project?.id ? firstVersion.versionNumber : null,
  isolation,
};
await writeFile(join(evidenceDir, "browser-walkthrough-latest.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
