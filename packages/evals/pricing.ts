/**
 * Token prices for the cost report, in US dollars per million tokens.
 *
 * Checked on 22 Dec 2026 from web searches. Sources disagreed, so check the providers' pricing
 * pages and override with EVAL_PRICE_INPUT / EVAL_PRICE_OUTPUT (per million tokens) if needed:
 *   - Gemini Flash: $0.75 in / $3.75 out (introductory price until 31 Dec 2026; $1.50 / $7.50
 *     after). "gemini-flash-latest" is an alias, so the model behind it can change.
 *     https://ai.google.dev/gemini-api/docs/pricing
 *   - Gemini Flash-Lite ("gemini-flash-lite-latest", tracks 3.5 Flash-Lite): $0.30 in / $2.50
 *     out per an aggregator dated 18 Dec 2026; not confirmed on Google's own page.
 *     https://www.getmaxim.ai/bifrost/llm-cost-calculator/model/gemini-flash-lite
 *   - Groq gpt-oss-120b: $0.15 in / $0.75 out per Groq's launch post; trackers also list
 *     $0.60 out, and one reports a rise to $0.33 / $0.71 in Dec 2026.
 *     https://groq.com/blog/day-zero-support-for-openai-open-models
 * Rupees use EVAL_USD_TO_INR (default 85, an assumption: set the day's rate).
 */
export const PRICES: Record<string, { input: number; output: number }> = {
  "google:gemini-flash-latest": { input: 0.75, output: 3.75 },
  "google:gemini-flash-lite-latest": { input: 0.3, output: 2.5 },
  "groq:openai/gpt-oss-120b": { input: 0.15, output: 0.75 },
};

export function priceFor(provider: string, modelId: string, env = process.env) {
  const known = PRICES[`${provider}:${modelId}`];
  const input = env.EVAL_PRICE_INPUT ? Number(env.EVAL_PRICE_INPUT) : known?.input;
  const output = env.EVAL_PRICE_OUTPUT ? Number(env.EVAL_PRICE_OUTPUT) : known?.output;
  const usdToInr = Number(env.EVAL_USD_TO_INR || 85);
  if (input === undefined || output === undefined) return null;
  return { input, output, usdToInr };
}

export function costUsd(
  tokens: { inputTokens: number; outputTokens: number },
  price: { input: number; output: number },
) {
  return (tokens.inputTokens * price.input + tokens.outputTokens * price.output) / 1_000_000;
}
