/**
 * Genie end to end, with a scripted model instead of a real LLM: real MCP client, real /mcp
 * server, real database. Checks the parts that are code, not prompt: ask/act, the place_order
 * gate, the stated price cap, the second confirmation above ₹2,000.
 */
import {
  fetchProfile,
  type GenieMessage,
  LAST_STEP_INSTRUCTION,
  MAX_STEPS,
  runGenieTurn,
} from "@twiggy/web/agent";
import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { httpFetch } from "./http";
import { startLocalServers } from "./local-servers";
import { createEvalToken } from "./mcp-client";
import { latestConfirmationId, scriptedModel, type Step, steps } from "./scripted-model";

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
    async say(text: string, model: LanguageModel) {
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

  it('"order my usual" in a new chat acts with get_usual_order instead of asking', async () => {
    const chat = await newChat();
    // An empty extraction would mean ASK; the usual is recognised in code before that.
    const model = scriptedModel(
      {},
      steps(
        () => ({ tool: "get_usual_order", input: {} }),
        () => ({ text: "No past orders yet. What would you like?" }),
      ),
    );
    const reply = await chat.say("Order my usual", model.model);
    expect(reply.metadata?.move).toBe("ACT");
    expect(model.calls.extract).toBe(0);
    const usual = toolParts(reply).find((p) => p.name === "get_usual_order")!;
    expect(usual.output.structuredContent).toMatchObject({ usual: null });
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

  it("the last step has no tools, so a reply never ends without words", async () => {
    const chat = await newChat();
    // A model that keeps searching while it has tools (intent 34 kept retrying a cart).
    const looping = scriptedModel({ food_anchor: "dessert" }, (_prompt, toolsOffered) =>
      toolsOffered > 0
        ? { tool: "search_restaurants", input: { query: "dessert" } }
        : { text: "Nothing fits under your budget." },
    );
    const reply = await chat.say("a dessert", looping.model);
    expect(looping.calls.toolsOffered).toHaveLength(MAX_STEPS);
    expect(looping.calls.toolsOffered.at(-1)).toBe(0);
    expect(looping.calls.toolsOffered.slice(0, -1).every((n) => n > 0)).toBe(true);
    expect(reply.parts.some((p) => p.type === "text" && p.text.length > 0)).toBe(true);
  });

  it("the last step is told to answer, and a reply with no words gets an honest fallback", async () => {
    const chat = await newChat();
    // Intents 34 and 50: the model searched until the last step, then returned no words.
    const prompts: string[] = [];
    const silent = scriptedModel({ food_anchor: "dessert" }, (prompt, toolsOffered) => {
      prompts.push(prompt);
      return toolsOffered > 0
        ? { tool: "search_restaurants", input: { query: "dessert" } }
        : { text: "" };
    });
    const reply = await chat.say("a dessert", silent.model);
    expect(prompts.at(-1)).toContain(LAST_STEP_INSTRUCTION);
    expect(prompts.slice(0, -1).some((p) => p.includes(LAST_STEP_INSTRUCTION))).toBe(false);
    const text = reply.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("");
    expect(text).toContain("couldn't settle on a good match");
    expect((await chat.orders()).orders).toHaveLength(0);
  });

  it("a turn the model provider fails throws, instead of returning an empty reply", async () => {
    const chat = await newChat();
    const overloaded = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("This model is currently experiencing high demand.");
      },
      doStream: async () => {
        throw new Error("This model is currently experiencing high demand.");
      },
    });
    await expect(chat.say("a dosa please", overloaded)).rejects.toThrow("Genie turn failed");
  });
});
