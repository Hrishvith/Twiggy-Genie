/**
 * The one provider switch: LLM_PROVIDER (google or groq) and LLM_MODEL. API keys are read by
 * the provider packages: GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY.
 * With Google, the other Flash model (or LLM_FALLBACK_MODEL) takes over a single call when the
 * chosen one is overloaded or rate-limited (fallback-model.ts).
 */
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import { withFallback } from "./fallback-model";

const DEFAULT_MODELS = {
  // An alias Google keeps pointing at its current Flash model.
  google: "gemini-flash-latest",
  groq: "openai/gpt-oss-120b",
} as const;

type Env = Record<string, string | undefined>;

export function modelSettings(env: Env = process.env) {
  const provider = env.LLM_PROVIDER ?? "google";
  if (provider !== "google" && provider !== "groq") {
    throw new Error(`LLM_PROVIDER must be "google" or "groq", not "${provider}".`);
  }
  return { provider, modelId: env.LLM_MODEL || DEFAULT_MODELS[provider] } as const;
}

export function chatModel(env: Env = process.env) {
  const { provider, modelId } = modelSettings(env);
  if (provider === "groq") return groq(modelId);
  const fallbackId = fallbackModelId(modelId, env);
  return fallbackId === modelId
    ? google(modelId)
    : withFallback(google(modelId), google(fallbackId));
}

/** Flash-Lite falls back to Flash, anything else to Flash-Lite, unless LLM_FALLBACK_MODEL says. */
export function fallbackModelId(modelId: string, env: Env = process.env): string {
  if (env.LLM_FALLBACK_MODEL) return env.LLM_FALLBACK_MODEL;
  return /lite/i.test(modelId) ? "gemini-flash-latest" : "gemini-flash-lite-latest";
}
