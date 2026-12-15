export type TextGenerationInput = {
  brief: string;
  title: string;
  contentType: string;
  language: string;
  tone: string;
  platform: string;
  project?: {
    name: string;
    industry: string;
    brand: string;
    audience: string;
  } | null;
  brand?: {
    name: string;
    description: string;
    audience: string;
    voice: string;
  } | null;
};

export type TextGenerationResult = {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
};

export type TextProvider = {
  id: string;
  label: string;
  mode: "local" | "development-demo";
  generate(input: TextGenerationInput): Promise<TextGenerationResult>;
};

export type TextProviderStatus = {
  configured: boolean;
  providerId: string | null;
  label: string | null;
  mode: "local" | "development-demo" | null;
  message: string;
};

export type TextProviderResolution = {
  provider: TextProvider | null;
  status: TextProviderStatus;
};
