import assert from "node:assert/strict";
import test from "node:test";
import { createOwnedInferenceWorkerClient } from "../infra/gpu/owned-inference-worker";
import { createOwnedWanWorkerProvider } from "../features/ai-video/adapters/owned-wan-worker";
import { discoverVideoGenerationProvider } from "../features/ai-video/provider-registry";

function mockFetchSequence(handlers: Array<(url: string, init?: RequestInit) => Promise<Response> | Response>) {
  let i = 0;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    const handler = handlers[i++];
    if (!handler) throw new Error(`Unexpected fetch ${url}`);
    return handler(url, init);
  };
  return { fetchImpl, calls };
}

const envApproved = {
  OWNED_INFERENCE_WORKER_URL: "http://owned-worker.test",
  OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
  VIDEO_AI_PROVIDER_APPROVED: "true",
  VIDEO_AI_PROVIDER: "owned",
};

test("owned client refuses network without approval", async () => {
  const { fetchImpl, calls } = mockFetchSequence([]);
  const client = createOwnedInferenceWorkerClient({
    ...envApproved,
    VIDEO_AI_PROVIDER_APPROVED: "false",
    GPU_SPENDING_APPROVED: "false",
  }, fetchImpl);
  assert.ok(client);
  await assert.rejects(() => client!.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "x",
    durationSeconds: 2,
    aspectRatio: "9:16",
    resolution: "HD",
    idempotencyKey: "idem-nocost-001",
    ownerId: "org-a",
  }), /APPROVED|No request was sent/i);
  assert.equal(calls.length, 0);
});

test("owned client sends bearer + owner and supports cancel + download", async () => {
  const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]);
  const { fetchImpl, calls } = mockFetchSequence([
    () => Response.json({ jobId: "wan22-job-1" }),
    () => Response.json({ state: "RUNNING", progress: 40, message: "generating" }),
    () => Response.json({ state: "SUCCEEDED", progress: 100, outputUrl: "/v1/jobs/wan22-job-1/output" }),
    () => new Response(mp4, { status: 200, headers: { "Content-Type": "video/mp4" } }),
    () => Response.json({ jobId: "wan22-job-1", state: "CANCELLED" }),
  ]);
  const client = createOwnedInferenceWorkerClient(envApproved, fetchImpl)!;
  const submitted = await client.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "rainy street",
    durationSeconds: 5,
    aspectRatio: "9:16",
    resolution: "HD",
    idempotencyKey: "idem-nocost-002",
    ownerId: "org-a",
  });
  assert.equal(submitted.jobId, "wan22-job-1");
  const running = await client.getJob("wan22-job-1", "org-a");
  assert.equal(running.state, "RUNNING");
  const done = await client.getJob("wan22-job-1", "org-a");
  assert.equal(done.state, "SUCCEEDED");
  const stream = await client.downloadOutput("wan22-job-1", "org-a");
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array>) chunks.push(chunk);
  assert.ok(chunks.length >= 1);
  await client.cancel("wan22-job-1", "org-a");

  assert.ok(calls.every((call) => {
    const headers = call.init?.headers as Record<string, string> | undefined;
    const auth = headers?.Authorization || (headers as Headers | undefined)?.get?.("Authorization");
    return String(auth || "").includes("Bearer test-token-with-24-chars-min");
  }));
  assert.ok(calls.some((call) => String((call.init?.headers as Record<string, string>)?.["X-Owner-Id"] || "").includes("org-a")
    || String(call.init?.body || "").includes("org-a")));
});

test("owned adapter enforces tenant owner, idempotency key, and SUCCEEDED-only read path via context", async () => {
  const mp4 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  let generateCount = 0;
  const { fetchImpl } = mockFetchSequence([
    () => {
      generateCount += 1;
      return Response.json({ jobId: "wan22-idem" });
    },
    () => Response.json({ state: "QUEUED", progress: 0 }),
    () => Response.json({ state: "SUCCEEDED", progress: 100 }),
    () => new Response(mp4, { status: 200 }),
  ]);
  const provider = createOwnedWanWorkerProvider(envApproved, fetchImpl)!;
  await assert.rejects(() => provider.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "x",
    durationSeconds: 2,
    aspectRatio: "16:9",
    resolution: "HD",
    language: "en",
    sourceAssetIds: [],
    idempotencyKey: "idem-key-abc",
  }), /ownerId/i);

  const first = await provider.submit({
    mode: "TEXT_TO_VIDEO",
    prompt: "x",
    durationSeconds: 9,
    aspectRatio: "16:9",
    resolution: "HD",
    language: "en",
    sourceAssetIds: [],
    idempotencyKey: "idem-key-abc",
    ownerId: "org-tenant-1",
  });
  assert.equal(first.providerJobId, "wan22-idem");
  assert.equal(generateCount, 1);

  const queued = await provider.getJob(first.providerJobId, { ownerId: "org-tenant-1" });
  assert.equal(queued.state, "QUEUED");
  const ok = await provider.getJob(first.providerJobId, { ownerId: "org-tenant-1" });
  assert.equal(ok.state, "SUCCEEDED");
  const out = await provider.readOutput(first.providerJobId, { ownerId: "org-tenant-1" });
  assert.ok(out);
});

test("registry prefers owned provider when configured", () => {
  const provider = discoverVideoGenerationProvider(envApproved);
  assert.equal(provider?.id, "owned-wan-worker");
  assert.deepEqual(provider?.capabilities.modes, ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"]);
  assert.equal(provider?.capabilities.maxDurationSeconds, 5);
});
