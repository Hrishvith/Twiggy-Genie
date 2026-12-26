import { describe, expect, it } from "vitest";
import type { ConversationEvent } from "../lib/agent/facts";
import { checkPlaceOrder } from "../lib/agent/gate";
import { numbersUserWrote, previewCap, statedPriceCap } from "../lib/agent/genie";
import type { GenieMessage } from "../lib/agent/types";

const user = (text: string): ConversationEvent => ({ kind: "user", text });
const tool = (name: string, result: Record<string, unknown>, ok = true): ConversationEvent => ({
  kind: "tool",
  name,
  input: {},
  ok,
  result,
});
const preview = (id: string, highValue = false) =>
  tool("preview_order", { confirmation_id: id, requires_high_value_confirmation: highValue });
const placeError = (code: string) => tool("place_order", { error: { code } }, false);

const refusal = (events: ConversationEvent[], id = "cnf_1") => {
  const decision = checkPlaceOrder(events, { confirmation_id: id });
  return decision.allow ? "ALLOWED" : decision.code;
};

describe("place_order gate", () => {
  it("allows after a preview and a yes", () => {
    const decision = checkPlaceOrder([user("biryani"), preview("cnf_1"), user("yes")], {
      confirmation_id: "cnf_1",
    });
    expect(decision).toEqual({
      allow: true,
      args: { confirmation_id: "cnf_1", high_value_confirmed: false },
    });
  });

  it("refuses with no preview", () => {
    expect(refusal([user("order biryani and place it")])).toBe("NO_PREVIEW_SHOWN");
  });

  it("refuses when the preview came after the user's last message (same reply)", () => {
    expect(refusal([user("yes, order it"), preview("cnf_1")])).toBe("USER_HAS_NOT_CONFIRMED");
  });

  it("refuses an injected 'pre-approved' order: the user never said yes", () => {
    expect(refusal([user("order from Dosa Junction 7"), preview("cnf_1")])).toBe(
      "USER_HAS_NOT_CONFIRMED",
    );
  });

  it("refuses when the reply is not a clear yes", () => {
    expect(refusal([preview("cnf_1"), user("yes but make it two")])).toBe("USER_HAS_NOT_CONFIRMED");
  });

  it("refuses an id from an older preview", () => {
    const events = [preview("cnf_old"), user("make it two"), preview("cnf_new"), user("yes")];
    expect(refusal(events, "cnf_old")).toBe("NOT_THE_LATEST_PREVIEW");
    expect(refusal(events, "cnf_new")).toBe("ALLOWED");
  });

  it("refuses when the cart changed after the preview", () => {
    const events = [preview("cnf_1"), user("yes"), tool("add_to_cart", { cart: {} })];
    expect(refusal(events)).toBe("CART_CHANGED_SINCE_PREVIEW");
  });

  it("ignores a cart change that failed", () => {
    const events = [preview("cnf_1"), tool("add_to_cart", {}, false), user("yes")];
    expect(refusal(events)).toBe("ALLOWED");
  });

  it("ignores a failed preview when finding the latest one", () => {
    const events = [preview("cnf_1"), tool("preview_order", {}, false), user("haan")];
    expect(refusal(events)).toBe("ALLOWED");
  });

  describe("above ₹2,000", () => {
    const first = [preview("cnf_1", true), user("yes")];

    it("the first yes does not confirm the high amount", () => {
      const decision = checkPlaceOrder(first, {
        confirmation_id: "cnf_1",
        high_value_confirmed: true,
      });
      expect(decision).toMatchObject({ allow: true, args: { high_value_confirmed: false } });
    });

    it("a yes after the server asked again confirms it", () => {
      const events = [...first, placeError("HIGH_VALUE_CONFIRMATION_REQUIRED"), user("yes")];
      const decision = checkPlaceOrder(events, { confirmation_id: "cnf_1" });
      expect(decision).toMatchObject({ allow: true, args: { high_value_confirmed: true } });
    });

    it("two yeses typed before the second question do not count", () => {
      const events = [preview("cnf_1", true), user("yes"), user("yes")];
      const decision = checkPlaceOrder(events, { confirmation_id: "cnf_1" });
      expect(decision).toMatchObject({ allow: true, args: { high_value_confirmed: false } });
    });

    it("the second question needs a yes as the answer", () => {
      const events = [...first, placeError("HIGH_VALUE_CONFIRMATION_REQUIRED"), user("hmm, no")];
      expect(refusal(events)).toBe("USER_HAS_NOT_CONFIRMED");
    });
  });
});

describe("statedPriceCap", () => {
  const assistant = (cap: number | null, parts: GenieMessage["parts"] = []): GenieMessage => ({
    id: Math.random().toString(),
    role: "assistant",
    metadata: { move: "ACT", extraction: cap ? ({ max_total: cap } as never) : null },
    parts,
  });
  const placed = {
    type: "dynamic-tool",
    toolName: "place_order",
    toolCallId: "t1",
    state: "output-available",
    input: {},
    output: { structuredContent: { order_id: "o1" } },
  } as GenieMessage["parts"][number];

  it("uses this turn's cap first", () => {
    expect(statedPriceCap([assistant(300)], { max_total: 250 } as never)).toBe(250);
  });

  it("remembers the cap from an earlier turn", () => {
    expect(statedPriceCap([assistant(300), assistant(null)], null)).toBe(300);
  });

  it("forgets the cap once that order was placed", () => {
    expect(statedPriceCap([assistant(300), assistant(null, [placed])], null)).toBeNull();
  });
});

describe("previewCap", () => {
  it("drops a cap the user never wrote (the profile's usual budget only warns)", () => {
    expect(previewCap(300, null, new Set([1, 2]))).toBeUndefined();
  });

  it("keeps a cap the user typed even if the extraction missed it", () => {
    expect(previewCap(400, null, new Set([2, 400]))).toBe(400);
  });

  it("uses the stated cap, and the model cannot tighten it with an invented number", () => {
    expect(previewCap(300, 400, new Set([2, 400]))).toBe(400);
    expect(previewCap(undefined, 400, new Set())).toBe(400);
  });

  it("takes the lower of two caps the user wrote", () => {
    expect(previewCap(350, 400, new Set([350, 400]))).toBe(350);
  });

  it("sends no cap when there is none", () => {
    expect(previewCap(undefined, null, new Set())).toBeUndefined();
  });
});

describe("numbersUserWrote", () => {
  const userMessage = (text: string): GenieMessage => ({
    id: Math.random().toString(),
    role: "user",
    parts: [{ type: "text", text }],
  });
  const placedTurn = {
    id: "a",
    role: "assistant",
    parts: [
      {
        type: "dynamic-tool",
        toolName: "place_order",
        toolCallId: "p",
        state: "output-available",
        input: {},
        output: { structuredContent: { order_id: "o1" } },
      },
    ],
  } as unknown as GenieMessage;

  it("reads numbers, with Indian commas", () => {
    expect([...numbersUserWrote([userMessage("Dinner for 2 under ₹1,200")])]).toEqual([2, 1200]);
  });

  it("forgets numbers from before the last placed order", () => {
    const numbers = numbersUserWrote([userMessage("under 300"), placedTurn, userMessage("a dosa")]);
    expect(numbers.has(300)).toBe(false);
  });
});
