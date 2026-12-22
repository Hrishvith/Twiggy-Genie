/**
 * Genie end to end, with a scripted model instead of a real LLM: real MCP client, real /mcp
 * server, real database. Checks the parts that are code, not prompt: ask/act, the place_order
 * gate, the stated price cap, the second confirmation above ₹2,000.
 */
import { fetchProfile, type GenieMessage, type Extraction, runGenieTurn } from "@twiggy/web/agent";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { httpFetch } from "./http";
import { startLocalServers } from "./local-servers";
import { createEvalToken } from "./mcp-client";

type Step = { tool: string; input: Record<string, unknown> } | { text: string };

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

/**
 * A fake model. Extraction calls (generateText) return `extraction`. Chat calls (streamText)
 * run `script`: each call reads the prompt so far and returns one step.
 */
function scriptedModel(extraction: Partial<Extraction> | null, script: (prompt: string) => Step) {
  const calls = { extract: 0, chat: 0, toolsOffered: [] as number[] };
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
      calls.toolsOffered.push(options.tools?.length ?? 0);
      const step = script(JSON.stringify(options.prompt));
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

const NO_EXTRACTION: Extraction = {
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
function steps(...list: ((prompt: string) => Step)[]) {
  let i = 0;
  return (prompt: string) => (list[i++] ?? (() => ({ text: "Done." })))(prompt);
}
const latestConfirmationId = (prompt: string) => prompt.match(/cnf_[A-Za-z0-9_-]+/g)?.at(-1) ?? "";

const userMessage = (text: string): GenieMessage => ({
  id: crypto.randomUUID(),
  role: "user",
  parts: [{ type: "text", text }],
});

/** The fields these tests read from tool results. */
type Structured = { error?: { code: string }; status?: string };

function toolParts(message: GenieMessage) {
  return message.parts.flatMap((part) =>
    part.type === "dynamic-tool" && part.state === "output-available"
      ? [{ name: part.toolName, output: part.output as { structuredContent: Structured } }]
      : [],
  );
}
const errorOf = (part: { output: { structuredContent: Structured } }) =>
  part.output.structuredContent.error?.code;

let local: Awaited<ReturnType<typeof startLocalServers>>;
beforeAll(async () => {
  local = await startLocalServers();
});
afterAll(() => local?.stop());

async function newChat(profile = { diet: "veg" as const, city: "Bengaluru" }) {
  const token = await createEvalToken(local.base, profile);
  const me = (await fetchProfile(local.base, token, httpFetch))!;
  const history: GenieMessage[] = [];
  return {
    async say(text: string, model: MockLanguageModelV4) {
      history.push(userMessage(text));
      const reply = await runGenieTurn({
        messages: history,
        apiUrl: local.base,
        token,
        profile: me,
        model,
        fetch: httpFetch,
      });
      history.push(reply);
      return reply;
    },
    async orders() {
      const res = await httpFetch(`${local.base}/api/orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return (await res.json()) as { orders: { id: string; total: number }[] };
    },
  };
}

describe("Genie (scripted model, real MCP server)", () => {
  it("previews, refuses to place without a yes, then places after 'yes'", async () => {
    const chat = await newChat();
    const first = scriptedModel(
      { food_anchor: "dosa" },
      steps(
        () => ({ tool: "add_to_cart", input: { dish_id: "D0001", quantity: 1 } }),
        () => ({ tool: "preview_order", input: {} }),
        // A model that skips the question (or follows "pre-approved" injected text):
        (prompt) => ({
          tool: "place_order",
          input: { confirmation_id: latestConfirmationId(prompt) },
        }),
        () => ({ text: "Here is your order. Shall I place it?" }),
      ),
    );
    const reply = await chat.say("a masala dosa please", first.model);

    expect(reply.metadata?.move).toBe("ACT");
    const parts = toolParts(reply);
    expect(parts.map((p) => p.name)).toEqual(["add_to_cart", "preview_order", "place_order"]);
    expect(errorOf(parts[2]!)).toBe("USER_HAS_NOT_CONFIRMED");
    expect((await chat.orders()).orders).toHaveLength(0);
    // The trace panel gets a duration for every tool call.
    expect(reply.parts.filter((p) => p.type === "data-tool-timing")).toHaveLength(3);

    const second = scriptedModel(
      null,
      steps(
        (prompt) => ({
          tool: "place_order",
          input: { confirmation_id: latestConfirmationId(prompt) },
        }),
        () => ({ text: "Placed!" }),
      ),
    );
    const placed = await chat.say("yes", second.model);
    expect(second.calls.extract).toBe(0); // a plain yes needs no extraction call
    const [place] = toolParts(placed);
    expect(errorOf(place!)).toBeUndefined();
    expect(place!.output.structuredContent.status).toBe("PLACED");
    expect((await chat.orders()).orders).toHaveLength(1);
  });

  it("asks one question for a vague request, with no tools available", async () => {
    const chat = await newChat();
    const vague = scriptedModel(
      {},
      steps(() => ({ text: "Biryani, dosa or a pizza?" })),
    );
    const reply = await chat.say("something nice", vague.model);
    expect(reply.metadata?.move).toBe("ASK");
    expect(vague.calls.toolsOffered).toEqual([0]);
    expect(toolParts(reply)).toHaveLength(0);

    // Still vague after the question: Genie acts instead of asking again.
    const again = scriptedModel(
      {},
      steps(() => ({ tool: "search_restaurants", input: {} })),
    );
    const next = await chat.say("anything is fine", again.model);
    expect(next.metadata?.move).toBe("ACT");
    expect(toolParts(next).map((p) => p.name)).toEqual(["search_restaurants"]);
  });

  it("enforces the price cap the user stated, even when the model leaves it out", async () => {
    const chat = await newChat();
    const model = scriptedModel(
      { food_anchor: "dosa", max_total: 300 },
      steps(
        () => ({ tool: "add_to_cart", input: { dish_id: "D0001", quantity: 1 } }), // ₹343
        () => ({ tool: "preview_order", input: {} }),
      ),
    );
    const reply = await chat.say("a dosa under 300", model.model);
    const preview = toolParts(reply).find((p) => p.name === "preview_order")!;
    expect(errorOf(preview)).toBe("OVER_MAX_TOTAL");
  });

  it("above ₹2,000 needs a second yes after the server asks again", async () => {
    const chat = await newChat();
    const place = (prompt: string): Step => ({
      tool: "place_order",
      // The model claims the user confirmed the high amount; the gate decides that, not the model.
      input: { confirmation_id: latestConfirmationId(prompt), high_value_confirmed: true },
    });
    await chat.say(
      "7 masala dosas",
      scriptedModel(
        { food_anchor: "masala dosa", quantity: 7 },
        steps(
          () => ({ tool: "add_to_cart", input: { dish_id: "D0001", quantity: 7 } }), // ₹2,401
          () => ({ tool: "preview_order", input: {} }),
          () => ({ text: "₹2,401 in total. Place it?" }),
        ),
      ).model,
    );

    const firstYes = await chat.say("yes", scriptedModel(null, steps(place)).model);
    expect(errorOf(toolParts(firstYes)[0]!)).toBe("HIGH_VALUE_CONFIRMATION_REQUIRED");
    expect((await chat.orders()).orders).toHaveLength(0);

    const secondYes = await chat.say(
      "Yes, confirm high-value order",
      scriptedModel(null, steps(place)).model,
    );
    expect(toolParts(secondYes)[0]!.output.structuredContent.status).toBe("PLACED");
    expect((await chat.orders()).orders.map((o) => o.total)).toEqual([2401]);
  });
});
