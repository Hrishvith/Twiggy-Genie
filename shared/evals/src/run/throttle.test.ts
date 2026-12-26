/** The eval rate limiter: reads the provider's 429, waits, retries, and counts refusals. */
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { describe, expect, it } from "vitest";
import { providerTrouble, rateLimitRefusal, throttle } from "./throttle";

const refusal = (body: string) =>
  Object.assign(new Error("quota"), { statusCode: 429, responseBody: body });

describe("rateLimitRefusal", () => {
  it("reads the retry delay and spots a daily quota", () => {
    expect(rateLimitRefusal(refusal('"retryDelay": "13s"'))).toEqual({
      waitMs: 14_000,
      daily: false,
    });
    expect(
      rateLimitRefusal(refusal('"quotaId": "GenerateRequestsPerDayPerProject"')),
    ).toMatchObject({ daily: true });
    expect(rateLimitRefusal(Object.assign(new Error("busy"), { statusCode: 503 }))).toEqual({
      waitMs: 15_000,
      daily: false,
    });
    expect(rateLimitRefusal(Object.assign(new Error("boom"), { statusCode: 500 }))).toBeNull();
  });
});

describe("throttle", () => {
  it("retries a per-minute refusal, then succeeds", async () => {
    let calls = 0;
    const fake = {
      doGenerate: async () => {
        if (++calls === 1) throw refusal('"retryDelay": "0s"');
        return "ok";
      },
    } as unknown as LanguageModelV4;
    const model = throttle(fake, 60_000);
    expect(await model.doGenerate({} as never)).toBe("ok");
    expect(calls).toBe(2);
  });

  it("gives up at once on a daily quota and records it", async () => {
    const before = providerTrouble.refusedCalls;
    const fake = {
      doStream: async () => {
        throw refusal('"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"');
      },
    } as unknown as LanguageModelV4;
    await expect(throttle(fake, 60_000).doStream({} as never)).rejects.toThrow("quota");
    expect(providerTrouble.refusedCalls).toBe(before + 1);
    expect(providerTrouble.dailyQuotaUsedUp).toBe(true);
  });
});
