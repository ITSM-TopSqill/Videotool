import assert from "node:assert/strict";
import { test } from "node:test";
import { DevelopmentDemoTextProvider, OllamaTextProvider, resolveTextProvider } from "../features/ai-text/providers";
import type { TextGenerationInput } from "../features/ai-text/types";

const sample: TextGenerationInput = {
  brief: "Announce a new community event using only supplied facts.",
  title: "Community event",
  contentType: "Social post",
  language: "English",
  tone: "Friendly",
  platform: "LinkedIn",
  project: null,
  brand: null,
};

test("no provider is enabled by default and development demo is blocked in production", () => {
  const unset = resolveTextProvider({ NODE_ENV: "development" });
  assert.equal(unset.provider, null);
  assert.equal(unset.status.configured, false);
  assert.match(unset.status.message, /Manual drafting is available/);

  const productionDemo = resolveTextProvider({ NODE_ENV: "production", AI_TEXT_PROVIDER: "development-demo" });
  assert.equal(productionDemo.provider, null);
  assert.match(productionDemo.status.message, /disabled in production/);
});

test("development demo labels its deterministic content clearly", async () => {
  const provider = new DevelopmentDemoTextProvider();
  const result = await provider.generate(sample);
  assert.match(result.text, /^\[DEVELOPMENT DEMO — NOT AI GENERATED\]/);
  assert.match(result.text, /deterministic sample/);
});

test("local Ollama adapter sends a non-streaming chat and records returned usage", async () => {
  let requestedUrl = "";
  const requestedBodies: Record<string, unknown>[] = [];
  const provider = new OllamaTextProvider("http://127.0.0.1:11434", "test-model", async (input, init) => {
    requestedUrl = String(input);
    requestedBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return Response.json({ message: { content: "A careful draft." }, prompt_eval_count: 12, eval_count: 7 });
  });
  const result = await provider.generate(sample);
  assert.equal(requestedUrl, "http://127.0.0.1:11434/api/chat");
  assert.equal(requestedBodies[0]?.stream, false);
  assert.equal(requestedBodies[0]?.model, "test-model");
  assert.equal(result.text, "A careful draft.");
  assert.equal(result.inputTokens, 12);
  assert.equal(result.outputTokens, 7);
});

test("provider selection accepts only a loopback Ollama endpoint", () => {
  const accepted = resolveTextProvider({ NODE_ENV: "development", AI_TEXT_PROVIDER: "ollama", OLLAMA_MODEL: "local-model", OLLAMA_BASE_URL: "http://localhost:11434" });
  assert.equal(accepted.provider?.id, "ollama-local");
  const rejected = resolveTextProvider({ NODE_ENV: "development", AI_TEXT_PROVIDER: "ollama", OLLAMA_MODEL: "local-model", OLLAMA_BASE_URL: "https://provider.example" });
  assert.equal(rejected.provider, null);
  assert.equal(rejected.status.configured, false);
});

test("local Ollama adapter converts network and invalid response failures to safe errors", async () => {
  const offline = new OllamaTextProvider("http://127.0.0.1:11434", "test-model", async () => { throw new Error("private network details"); });
  await assert.rejects(offline.generate(sample), /could not be reached/);
  const empty = new OllamaTextProvider("http://127.0.0.1:11434", "test-model", async () => Response.json({ message: { content: "  " } }));
  await assert.rejects(empty.generate(sample), /returned no draft text/);
});
