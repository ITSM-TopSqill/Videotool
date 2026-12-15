import type { TextGenerationInput, TextGenerationResult, TextProvider, TextProviderResolution } from "./types";

const UNIVERSAL_SYSTEM_PROMPT = [
  "You are a careful marketing writing assistant for businesses across all industries.",
  "Use only the facts supplied in the project and brand context. Do not invent claims, prices, statistics, certifications, guarantees, testimonials, or customer results.",
  "If needed information is missing, use neutral wording or mark it [needs review].",
  "Return only the requested content draft. A human will review it before use or publication.",
].join(" ");

export function buildTextPrompt(input: TextGenerationInput): string {
  return JSON.stringify({
    task: "Write a first draft of the requested business content.",
    title: input.title,
    format: input.contentType,
    language: input.language,
    tone: input.tone,
    destination: input.platform || "General use",
    brief: input.brief,
    projectContext: input.project ?? null,
    brandContext: input.brand ?? null,
  });
}

export class DevelopmentDemoTextProvider implements TextProvider {
  readonly id = "development-demo";
  readonly label = "Development demo provider";
  readonly mode = "development-demo" as const;

  async generate(input: TextGenerationInput): Promise<TextGenerationResult> {
    return {
      text: [
        "[DEVELOPMENT DEMO — NOT AI GENERATED]",
        `Draft title: ${input.title}`,
        `Format and language: ${input.contentType} · ${input.language}`,
        `Tone: ${input.tone}`,
        "",
        "This deterministic sample is included only to test the save and editing workflow.",
        `Brief supplied: ${input.brief}`,
      ].join("\n"),
    };
  }
}

function localOllamaBaseUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(url.hostname)) return null;
    if (!/^(http|https):$/.test(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export class OllamaTextProvider implements TextProvider {
  readonly id = "ollama-local";
  readonly label: string;
  readonly mode = "local" as const;

  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly fetcher: typeof fetch = fetch
  ) {
    this.label = `Local Ollama · ${model}`;
  }

  async generate(input: TextGenerationInput): Promise<TextGenerationResult> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          messages: [
            { role: "system", content: UNIVERSAL_SYSTEM_PROMPT },
            { role: "user", content: buildTextPrompt(input) },
          ],
          options: { temperature: 0.7 },
        }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch {
      throw new Error("The local text provider could not be reached. Check that Ollama is running and the model is installed.");
    }
    if (!response.ok) {
      throw new Error(`The local text provider returned HTTP ${response.status}. Check the selected model and try again.`);
    }
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new Error("The local text provider returned an unreadable response.");
    }
    if (typeof result !== "object" || result === null) {
      throw new Error("The local text provider returned an empty response.");
    }
    const data = result as Record<string, unknown>;
    const message = typeof data.message === "object" && data.message !== null
      ? data.message as Record<string, unknown>
      : null;
    const text = typeof message?.content === "string" ? message.content.trim() : "";
    if (!text) throw new Error("The local text provider returned no draft text.");
    return {
      text,
      inputTokens: typeof data.prompt_eval_count === "number" ? data.prompt_eval_count : undefined,
      outputTokens: typeof data.eval_count === "number" ? data.eval_count : undefined,
    };
  }
}

export function resolveTextProvider(environment: NodeJS.ProcessEnv = process.env): TextProviderResolution {
  const requested = environment.AI_TEXT_PROVIDER?.trim().toLowerCase();
  if (requested === "development-demo") {
    if (environment.NODE_ENV === "production") {
      return {
        provider: null,
        status: { configured: false, providerId: null, label: null, mode: null, message: "The development demo provider is disabled in production." },
      };
    }
    const provider = new DevelopmentDemoTextProvider();
    return {
      provider,
      status: { configured: true, providerId: provider.id, label: provider.label, mode: provider.mode, message: "Output is a deterministic workflow demonstration, not AI-generated content." },
    };
  }

  if (requested === "ollama") {
    const baseUrl = localOllamaBaseUrl(environment.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434");
    const model = environment.OLLAMA_MODEL?.trim();
    if (!baseUrl || !model) {
      return {
        provider: null,
        status: { configured: false, providerId: null, label: null, mode: null, message: "Configure a local Ollama model and loopback URL to enable generation." },
      };
    }
    const provider = new OllamaTextProvider(baseUrl, model);
    return {
      provider,
      status: { configured: true, providerId: provider.id, label: provider.label, mode: provider.mode, message: "Text generation runs through your configured local Ollama service. No paid provider is called." },
    };
  }

  return {
    provider: null,
    status: { configured: false, providerId: null, label: null, mode: null, message: "No text provider is configured. Manual drafting is available; generation is disabled." },
  };
}
