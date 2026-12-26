/**
 * The one provider switch: LLM_PROVIDER (google or groq) and LLM_MODEL. API keys are read by
 * the provider packages: GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY.
 */
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";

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
  return provider === "groq" ? groq(modelId) : google(modelId);
}
