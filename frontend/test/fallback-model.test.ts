import { streamText } from "ai";
import {
  convertArrayToReadableStream,
  convertReadableStreamToArray,
  MockLanguageModelV4,
} from "ai/test";
import { describe, expect, it } from "vitest";
import { isOverloaded, withFallback } from "../lib/agent/fallback-model";
import { fallbackModelId } from "../lib/agent/model";

// The error Gemini sent inside the reply stream on the live site (Vercel log, 27 Dec).
const HIGH_DEMAND = {
  code: 503,
  message: "This model is currently experiencing high demand. Please try again later.",
  status: "UNAVAILABLE",
};

const finish = {
  type: "finish",
  finishReason: { unified: "stop", raw: "STOP" },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  },
};
const text = (id: string, words: string) => [
  { type: "text-start", id },
  { type: "text-delta", id, delta: words },
  { type: "text-end", id },
];

function model(parts: unknown[] | (() => never)) {
  let calls = 0;
  const mock = new MockLanguageModelV4({
    doStream: async () => {
      calls++;
      if (typeof parts === "function") parts();
      return { stream: convertArrayToReadableStream(parts as never[]) };
    },
  });
  return { mock, calls: () => calls };
}

async function streamParts(m: MockLanguageModelV4) {
  const { stream } = await m.doStream({ prompt: [] } as never);
  return convertReadableStreamToArray(stream);
}

describe("withFallback", () => {
  it("switches to the other model when the first reports high demand before any output", async () => {
    const first = model([
      { type: "stream-start", warnings: [] },
      { type: "error", error: HIGH_DEMAND },
    ]);
    const second = model([...text("1", "Here you go"), finish]);
    const parts = await streamParts(withFallback(first.mock, second.mock));
    expect(parts).toEqual([...text("1", "Here you go"), finish]);
    expect([first.calls(), second.calls()]).toEqual([1, 1]);
  });

  it("switches when the first call is refused outright (503)", async () => {
    const first = model(() => {
      throw Object.assign(new Error("overloaded"), { statusCode: 503 });
    });
    const second = model([...text("1", "ok"), finish]);
    expect(await streamParts(withFallback(first.mock, second.mock))).toEqual([
      ...text("1", "ok"),
      finish,
    ]);
  });

  it("keeps the first model's reply when it works", async () => {
    const first = model([{ type: "stream-start", warnings: [] }, ...text("1", "first"), finish]);
    const second = model([...text("1", "second"), finish]);
    const parts = await streamParts(withFallback(first.mock, second.mock));
    expect(parts).toEqual([{ type: "stream-start", warnings: [] }, ...text("1", "first"), finish]);
    expect(second.calls()).toBe(0);
  });

  it("does not switch on other errors, or once output has started", async () => {
    const badRequest = model([{ type: "error", error: { code: 400, status: "INVALID_ARGUMENT" } }]);
    const late = model([...text("1", "half"), { type: "error", error: HIGH_DEMAND }]);
    const second = model([...text("1", "second"), finish]);
    expect((await streamParts(withFallback(badRequest.mock, second.mock))).at(-1)).toMatchObject({
      type: "error",
    });
    expect((await streamParts(withFallback(late.mock, second.mock))).at(-1)).toMatchObject({
      type: "error",
    });
    expect(second.calls()).toBe(0);
  });

  it("works inside streamText: the user gets the second model's reply", async () => {
    const first = model([{ type: "error", error: HIGH_DEMAND }]);
    const second = model([...text("1", "Dal Makhani it is."), finish]);
    const result = streamText({ model: withFallback(first.mock, second.mock), prompt: "hi" });
    expect(await result.text).toBe("Dal Makhani it is.");
  });
});

describe("isOverloaded", () => {
  it("recognises 503 and 429 in their different shapes", () => {
    expect(isOverloaded(HIGH_DEMAND)).toBe(true);
    expect(isOverloaded({ statusCode: 429 })).toBe(true);
    expect(isOverloaded({ data: { code: 503 } })).toBe(true);
    expect(
      isOverloaded({ message: "Resource has been exhausted", status: "RESOURCE_EXHAUSTED" }),
    ).toBe(true);
    expect(isOverloaded({ statusCode: 400 })).toBe(false);
    expect(isOverloaded(undefined)).toBe(false);
  });
});

describe("fallbackModelId", () => {
  it("pairs Flash-Lite with Flash, and honours LLM_FALLBACK_MODEL", () => {
    expect(fallbackModelId("gemini-flash-lite-latest", {})).toBe("gemini-flash-latest");
    expect(fallbackModelId("gemini-flash-latest", {})).toBe("gemini-flash-lite-latest");
    expect(fallbackModelId("x", { LLM_FALLBACK_MODEL: "gemini-2.5-pro" })).toBe("gemini-2.5-pro");
  });
});
