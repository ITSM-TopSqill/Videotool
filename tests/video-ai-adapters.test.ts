import assert from "node:assert/strict";
import test from "node:test";
import { createRunwayVideoProvider } from "../features/ai-video/adapters/runway";
import { createFalVideoProvider } from "../features/ai-video/adapters/fal";
import { resolveConfiguredVideoGenerationStatus } from "../features/ai-video/provider-registry";
import { resolveSpeechCapabilityStatus } from "../features/ai-speech/registry";
import { resolveAsrCapabilityStatus } from "../features/ai-asr/registry";
import { resolvePresenterCapabilityStatus } from "../features/ai-presenter/registry";
import { scoreHighlightsFromTranscript } from "../features/video-studio/highlight-discovery";

test("Runway adapter refuses network without approval", async () => {
  const calls: string[] = [];
  const provider = createRunwayVideoProvider(
    { RUNWAY_API_KEY: "test-key", VIDEO_AI_PROVIDER_APPROVED: "false" },
    async (url) => {
      calls.push(String(url));
      return new Response("{}", { status: 200 });
    },
  );
  assert.ok(provider);
  await assert.rejects(
    () => provider!.submit({
      mode: "TEXT_TO_VIDEO",
      prompt: "A temple at dawn",
      durationSeconds: 5,
      aspectRatio: "16:9",
      resolution: "HD",
      language: "English",
      sourceAssetIds: [],
      idempotencyKey: "abc",
    }),
    /VIDEO_AI_PROVIDER_APPROVED/,
  );
  assert.equal(calls.length, 0);
});

test("Runway adapter submits text-to-video when approved", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const provider = createRunwayVideoProvider(
    { RUNWAY_API_KEY: "test-key", VIDEO_AI_PROVIDER_APPROVED: "true" },
    async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ id: "task-1" }), { status: 200 });
    },
  );
  assert.ok(provider);
  const result = await provider!.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "A temple at dawn",
    durationSeconds: 5,
    aspectRatio: "9:16",
    resolution: "FULL_HD",
    language: "English",
    sourceAssetIds: [],
    idempotencyKey: "abc",
  });
  assert.equal(result.providerJobId, "task-1");
  assert.match(calls[0]!.url, /\/v1\/text_to_video$/);
  assert.match(calls[0]!.body, /gen4\.5/);
  assert.match(calls[0]!.body, /720:1280/);
});

test("fal adapter queues MiniMax H3 Max Turbo text-to-video when approved", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const provider = createFalVideoProvider(
    { FAL_KEY: "fal-test", VIDEO_AI_PROVIDER_APPROVED: "true" },
    async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ request_id: "req-9" }), { status: 200 });
    },
  );
  assert.ok(provider);
  const result = await provider!.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "Monsoon street",
    durationSeconds: 5,
    aspectRatio: "16:9",
    resolution: "HD",
    language: "English",
    sourceAssetIds: [],
    idempotencyKey: "k",
  });
  assert.equal(result.providerJobId, "minimax/h3-max-turbo/text-to-video::req-9");
  assert.match(calls[0]!.url, /minimax\/h3-max-turbo\/text-to-video$/);
  const body = JSON.parse(calls[0]!.body) as Record<string, unknown>;
  assert.equal(body.resolution, "768P");
  assert.equal(body.prompt_expansion_mode, "disabled");
});

test("fal MiniMax image-to-video uses the documented image_url field", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const provider = createFalVideoProvider(
    { FAL_KEY: "fal-test", VIDEO_AI_PROVIDER_APPROVED: "true" },
    async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ request_id: "req-i2v" }), { status: 200 });
    },
  );
  assert.ok(provider);
  await provider!.submit({
    mode: "IMAGE_TO_VIDEO",
    prompt: "A gentle camera push in",
    durationSeconds: 5,
    aspectRatio: "16:9",
    resolution: "HD",
    language: "English",
    sourceAssetIds: ["https://assets.example.test/source.png"],
    idempotencyKey: "i2v",
  });
  const body = JSON.parse(calls[0]!.body) as Record<string, unknown>;
  assert.equal(body.image_url, "https://assets.example.test/source.png");
  assert.equal(body.start_image_url, undefined);
});

test("video generation status exposes adapter without claiming live success", () => {
  const status = resolveConfiguredVideoGenerationStatus({
    VIDEO_AI_PROVIDER: "runway",
    RUNWAY_API_KEY: "x",
    VIDEO_AI_PROVIDER_APPROVED: "false",
  });
  assert.equal(status.configured, false);
  assert.equal(status.providerId, "runway-dev");
  assert.match(status.message, /APPROVED/);
});

test("speech ASR presenter statuses stay honest without approval", async () => {
  const speech = await resolveSpeechCapabilityStatus({ SPEECH_PROVIDER: "azure", AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "eastus" });
  assert.equal(speech.configured, false);
  assert.match(speech.message, /SPEECH_PROVIDER_APPROVED/);
  const asr = await resolveAsrCapabilityStatus({ ASR_PROVIDER: "openai", OPENAI_API_KEY: "k" });
  assert.equal(asr.configured, false);
  assert.match(asr.message, /ASR_PROVIDER_APPROVED/);
  const presenter = resolvePresenterCapabilityStatus({ PRESENTER_PROVIDER: "runway-avatar", RUNWAY_API_KEY: "k" });
  assert.equal(presenter.configured, false);
  assert.match(presenter.message, /PRESENTER_PROVIDER_APPROVED/);
});

test("highlight scoring uses transcript cues not FFmpeg", () => {
  const highlights = scoreHighlightsFromTranscript([
    { startSeconds: 0, endSeconds: 2, text: "hi" },
    { startSeconds: 10, endSeconds: 25, text: "Important product launch announcement for new customers" },
    { startSeconds: 40, endSeconds: 52, text: "Thank you and goodbye" },
  ]);
  assert.ok(highlights.length >= 1);
  assert.equal(highlights[0]?.startSeconds, 10);
  assert.match(highlights[0]?.rationale ?? "", /Keyword|Length/);
});
