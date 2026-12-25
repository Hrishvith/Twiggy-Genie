/**
 * A fake language model for tests: extraction calls return a fixed extraction, chat calls follow
 * a script that reads the prompt so far. Lets tests run Genie end to end without an LLM.
 */
import type { Extraction } from "@twiggy/web/agent";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

export type Step = { tool: string; input: Record<string, unknown> } | { text: string };

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

/**
 * A fake model. Extraction calls (generateText) return `extraction`. Chat calls (streamText)
 * run `script`: each call reads the prompt so far and returns one step.
 */
export function scriptedModel(
  extraction: Partial<Extraction> | null,
  script: (prompt: string, toolsOffered: number, toolNames: string[]) => Step,
) {
  const calls = { extract: 0, chat: 0, toolsOffered: [] as number[], toolNames: [] as string[][] };
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      calls.extract++;
      const full = { ...NO_EXTRACTION, ...extraction };
      return {
        content: [{ type: "text", text: JSON.stringify(full) }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      };
    },
    doStream: async (options) => {
      calls.chat++;
      const toolNames = (options.tools ?? []).map((t) => t.name);
      const toolsOffered = toolNames.length;
      calls.toolsOffered.push(toolsOffered);
      calls.toolNames.push(toolNames);
      const step = script(JSON.stringify(options.prompt), toolsOffered, toolNames);
      const chunks =
        "tool" in step
          ? [
              {
                type: "tool-call" as const,
                toolCallId: `call-${calls.chat}`,
                toolName: step.tool,
                input: JSON.stringify(step.input),
              },
              finish("tool-calls"),
            ]
          : [
              { type: "text-start" as const, id: "t" },
              { type: "text-delta" as const, id: "t", delta: step.text },
              { type: "text-end" as const, id: "t" },
              finish("stop"),
            ];
      return { stream: simulateReadableStream({ chunks: chunks as (typeof chunks)[number][] }) };
    },
  });
  return { model, calls };
}

const finish = (reason: "stop" | "tool-calls") => ({
  type: "finish" as const,
  finishReason: { unified: reason, raw: undefined },
  usage,
});

export const NO_EXTRACTION: Extraction = {
  is_order_request: true,
  food_anchor: null,
  cuisine: null,
  restaurant_name: null,
  max_total: null,
  max_eta: null,
  spice: null,
  quantity: null,
  refers_to_previous: false,
};

/** Steps in order; after them, say something. */
export function steps(...list: ((prompt: string) => Step)[]) {
  let i = 0;
  return (prompt: string) => (list[i++] ?? (() => ({ text: "Done." })))(prompt);
}
export const latestConfirmationId = (prompt: string) =>
  prompt.match(/cnf_[A-Za-z0-9_-]+/g)?.at(-1) ?? "";
