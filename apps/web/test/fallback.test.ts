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

  it("asks for a dish when nothing changed", () => {
    expect(fallbackReply([])).toContain("Tell me a dish or a cuisine");
  });
});
