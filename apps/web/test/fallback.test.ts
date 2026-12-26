import { describe, expect, it } from "vitest";
import { type ToolEvent } from "../lib/agent/facts";
import { fallbackReply } from "../lib/agent/fallback";

const event = (name: string, ok = true): ToolEvent => ({
  kind: "tool",
  name,
  input: {},
  ok,
  result: undefined,
});

describe("fallbackReply", () => {
  it("points to the preview when the turn ended on one", () => {
    const events = [event("search_restaurants"), event("add_to_cart"), event("preview_order")];
    expect(fallbackReply(events)).toContain("Say yes to place it");
  });

  it("does not mention a preview the cart has changed since (intent 34 run 2)", () => {
    const events = [event("add_to_cart"), event("preview_order"), event("clear_cart")];
    expect(fallbackReply(events)).toContain("couldn't settle on a good match");
  });

  it("ignores a failed preview", () => {
    expect(fallbackReply([event("add_to_cart"), event("preview_order", false)])).toContain(
      "couldn't settle",
    );
  });

  it("mentions a placed order", () => {
    expect(fallbackReply([event("preview_order"), event("place_order")])).toContain("is placed");
  });

  it("after an add, says what is in the cart and offers the preview (intent 5 run 1)", () => {
    const cart = {
      items: [{ name: "Paneer Butter Masala (Combo)", quantity: 10 }],
      total: 2860,
    };
    const added: ToolEvent = { ...event("add_to_cart"), result: { cart } };
    expect(fallbackReply([event("search_restaurants"), added])).toBe(
      "Your cart now has 10 × Paneer Butter Masala (Combo) (₹2860 total). Shall I show you the order preview?",
    );
  });

  it("lists at most three dishes", () => {
    const items = ["A", "B", "C", "D", "E"].map((name) => ({ name, quantity: 1 }));
    const added: ToolEvent = {
      ...event("update_cart_item"),
      result: { cart: { items, total: 500 } },
    };
    expect(fallbackReply([added])).toContain("1 × A, 1 × B, 1 × C and 2 more (₹500 total)");
  });

  it("an empty cart or a cart without the fields falls back to asking for a dish", () => {
    const cleared: ToolEvent = {
      ...event("clear_cart"),
      result: { cart: { items: [], total: 0 } },
    };
    expect(fallbackReply([cleared])).toContain("Tell me a dish or a cuisine");
    expect(fallbackReply([event("add_to_cart")])).toContain("Tell me a dish or a cuisine");
  });

  it("asks for a dish when nothing changed", () => {
    expect(fallbackReply([])).toContain("Tell me a dish or a cuisine");
  });
});
