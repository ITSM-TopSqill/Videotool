import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { generateComfyImage, parseComfyProgressEvent, resolveImageProviderStatus } from "../features/ai-image/providers";
import { deterministicGenerationSeed } from "../features/creative-studio/generation-seed";

test("image variation seeds are stable across worker retries and distinct per slot", () => {
  assert.equal(deterministicGenerationSeed("job-123", 0), deterministicGenerationSeed("job-123", 0));
  assert.notEqual(deterministicGenerationSeed("job-123", 0), deterministicGenerationSeed("job-123", 1));
  assert.throws(() => deterministicGenerationSeed("job-123", 4), /variation slot/);
});

test("ComfyUI progress events are bounded and ignore a different active prompt", () => {
  assert.equal(parseComfyProgressEvent(JSON.stringify({ type: "progress", data: { value: 25, max: 100 } }), "prompt-a"), 25);
  assert.equal(parseComfyProgressEvent(JSON.stringify({ type: "progress", data: { prompt_id: "prompt-b", value: 50, max: 100 } }), "prompt-a"), null);
  assert.equal(parseComfyProgressEvent(JSON.stringify({ type: "progress", data: { value: 120, max: 100 } }), "prompt-a"), 100);
  assert.equal(parseComfyProgressEvent("not json", "prompt-a"), null);
});

test("image provider stays clearly unavailable when no provider is configured", async () => {
  const status = await resolveImageProviderStatus({});
  assert.equal(status.configured, false);
  assert.equal(status.available, false);
  assert.match(status.message, /No image-generation provider is configured/);
});

test("only a loopback ComfyUI provider may be selected", async () => {
  const status = await resolveImageProviderStatus({ AI_IMAGE_PROVIDER: "local-comfyui", AI_IMAGE_PROVIDER_URL: "https://example.com", AI_IMAGE_WORKFLOW_PATH: "not-read-for-url-test" });
  assert.equal(status.configured, true);
  assert.equal(status.available, false);
  assert.equal(status.providerId, "local-comfyui");
});

test("ComfyUI adapter sends a workflow, polls its job, and validates a generated PNG", { timeout: 15_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "uas-image-provider-"));
  const workflowPath = join(directory, "workflow.json");
  await writeFile(workflowPath, JSON.stringify({ prompt: "{{PROMPT}}", negative: "{{NEGATIVE_PROMPT}}", width: "{{WIDTH}}", height: "{{HEIGHT}}", seed: "{{SEED}}" }));
  const environment = { AI_IMAGE_PROVIDER: "local-comfyui", AI_IMAGE_PROVIDER_URL: "http://127.0.0.1:8188", AI_IMAGE_WORKFLOW_PATH: workflowPath };
  const generatedPng = await sharp({ create: { width: 1080, height: 1350, channels: 4, background: { r: 38, g: 72, b: 112, alpha: 1 } } }).png().toBuffer();
  const calls: string[] = [];
  const progress: number[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input); calls.push(url);
    if (url.endsWith("/system_stats")) return Response.json({ ok: true });
    if (url.endsWith("/prompt")) {
      const body = JSON.parse(String(init?.body)) as { prompt: Record<string, string> };
      assert.equal(body.prompt.prompt, "A modern editorial campaign");
      assert.equal(body.prompt.width, "1080");
      return Response.json({ prompt_id: "job-123" });
    }
    if (url.endsWith("/history/job-123")) return Response.json({ "job-123": { outputs: { "9": { images: [{ filename: "result.png", type: "output" }] } } } });
    if (url.includes("/view?")) return new Response(generatedPng, { headers: { "Content-Type": "image/png" } });
    return new Response("Not found", { status: 404 });
  };
  try {
    const status = await resolveImageProviderStatus(environment, fetcher);
    assert.equal(status.available, true);
    const result = await generateComfyImage({ prompt: "A modern editorial campaign", width: 1080, height: 1350, seed: 42, onProgress: (percent) => progress.push(percent) }, environment, fetcher);
    assert.equal(result.mimeType, "image/png");
    assert.equal(result.seed, 42);
    assert.equal(result.bytes[0], 137);
    assert.ok(calls.some((url) => url.endsWith("/prompt")));
    assert.ok(calls.some((url) => url.endsWith("/history/job-123")));
    assert.ok(progress.includes(1));
    assert.ok(progress.includes(99));
    assert.ok(progress.includes(100));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("image-to-image request is rejected when the configured workflow lacks an input image slot", async () => {
  const directory = await mkdtemp(join(tmpdir(), "uas-image-provider-input-"));
  const workflowPath = join(directory, "workflow.json");
  await writeFile(workflowPath, JSON.stringify({ prompt: "{{PROMPT}}", negative: "{{NEGATIVE_PROMPT}}", width: "{{WIDTH}}", height: "{{HEIGHT}}", seed: "{{SEED}}" }));
  const environment = { AI_IMAGE_PROVIDER: "local-comfyui", AI_IMAGE_PROVIDER_URL: "http://localhost:8188", AI_IMAGE_WORKFLOW_PATH: workflowPath };
  try {
    await assert.rejects(generateComfyImage({ prompt: "Reference", width: 512, height: 512, source: { bytes: new Uint8Array([1]), mimeType: "image/png", filename: "source.png" } }, environment, async () => Response.json({})), /does not support reference images/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("reference-image workflow uploads a private source to the local provider and fills its input slot", { timeout: 15_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "uas-image-provider-reference-"));
  const workflowPath = join(directory, "workflow.json");
  await writeFile(workflowPath, JSON.stringify({ prompt: "{{PROMPT}}", negative: "{{NEGATIVE_PROMPT}}", width: "{{WIDTH}}", height: "{{HEIGHT}}", seed: "{{SEED}}", source: "{{INPUT_IMAGE}}" }));
  const environment = { AI_IMAGE_PROVIDER: "local-comfyui", AI_IMAGE_PROVIDER_URL: "http://127.0.0.1:8188", AI_IMAGE_WORKFLOW_PATH: workflowPath };
  const generatedPng = await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 126, g: 66, b: 122, alpha: 1 } } }).png().toBuffer();
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/system_stats")) return Response.json({ ok: true });
    if (url.endsWith("/upload/image")) { assert.ok(init?.body instanceof FormData); return Response.json({ name: "source.png", subfolder: "" }); }
    if (url.endsWith("/prompt")) { const body = JSON.parse(String(init?.body)) as { prompt: Record<string, string> }; assert.equal(body.prompt.source, "source.png"); return Response.json({ prompt_id: "reference-job" }); }
    if (url.endsWith("/history/reference-job")) return Response.json({ "reference-job": { outputs: { "1": { images: [{ filename: "reference-result.png", type: "output" }] } } } });
    if (url.includes("/view?")) return new Response(generatedPng, { headers: { "Content-Type": "image/png" } });
    return new Response("Not found", { status: 404 });
  };
  try {
    assert.equal((await resolveImageProviderStatus(environment, fetcher)).supportsImageToImage, true);
    const output = await generateComfyImage({ prompt: "Use the product as reference", width: 512, height: 512, source: { bytes: new Uint8Array([137, 80, 78, 71]), mimeType: "image/png", filename: "workspace-source.png" } }, environment, fetcher);
    assert.equal(output.mimeType, "image/png");
    assert.deepEqual(await sharp(output.bytes).metadata().then(({ width, height }) => ({ width, height })), { width: 512, height: 512 });
  } finally { await rm(directory, { recursive: true, force: true }); }
});
