/**
 * Keeps the evals inside the model provider's rate limit. Free tiers allow few requests per
 * minute (Gemini Flash-Lite: 15), and a refused call would otherwise show up as a Genie
 * failure. This wraps the model so that
 *   - calls start at most EVAL_RPM times a minute (default 14),
 *   - a 429 waits for the delay the provider asks for (a 503 "overloaded" waits 15 s), then
 *     tries again (up to 6 times),
 *   - calls that still fail are counted, so the runner can mark that conversation as an error
 *     instead of grading it, and stop early once a daily quota is used up.
 * Only the eval runner uses this; Genie itself is unchanged.
 */
import type { LanguageModelV4 } from "@ai-sdk/provider";

export const providerTrouble = { refusedCalls: 0, dailyQuotaUsedUp: false };

const MAX_TRIES = 6;

export function throttle(model: LanguageModelV4, rpm = Number(process.env.EVAL_RPM || 14)) {
  const gapMs = Math.ceil(60_000 / rpm);
  let nextStart = 0;

  async function slot() {
    const now = Date.now();
    const wait = Math.max(0, nextStart - now);
    nextStart = Math.max(now, nextStart) + gapMs;
    if (wait > 0) await sleep(wait);
  }

  async function call<T>(run: () => PromiseLike<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      await slot();
      try {
        return await run();
      } catch (error) {
        const refusal = rateLimitRefusal(error);
        if (!refusal) throw error;
        if (refusal.daily) providerTrouble.dailyQuotaUsedUp = true;
        if (refusal.daily || attempt >= MAX_TRIES) {
          providerTrouble.refusedCalls++;
          throw error;
        }
        console.warn(`Rate limited; waiting ${refusal.waitMs / 1000}s (try ${attempt}).`);
        await sleep(refusal.waitMs);
      }
    }
  }

  return new Proxy(model, {
    get(target, key, receiver) {
      if (key === "doGenerate") {
        return (options: Parameters<LanguageModelV4["doGenerate"]>[0]) =>
          call(() => target.doGenerate(options));
      }
      if (key === "doStream") {
        return (options: Parameters<LanguageModelV4["doStream"]>[0]) =>
          call(() => target.doStream(options));
      }
      return Reflect.get(target, key, receiver);
    },
  });
}

/**
 * A 429 (rate limit) or 503 (overloaded) from the provider: how long to wait, and whether a
 * daily quota is gone.
 */
export function rateLimitRefusal(error: unknown): { waitMs: number; daily: boolean } | null {
  const e = error as { statusCode?: number; responseBody?: string; message?: string };
  if (e?.statusCode === 503) return { waitMs: 15_000, daily: false };
  if (e?.statusCode !== 429) return null;
  const body = `${e.responseBody ?? ""} ${e.message ?? ""}`;
  const seconds = Number(body.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1] ?? 20);
  return { waitMs: (seconds + 1) * 1000, daily: /PerDay/i.test(body) };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
