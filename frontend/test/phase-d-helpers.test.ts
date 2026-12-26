import { describe, expect, it } from "vitest";
import type { ConversationEvent } from "../lib/agent/facts";
import { errorHelp, formatOpening } from "../lib/ui/error-help";
import { clock, previewCardFromEvents, secondsLeft } from "../lib/ui/preview-card";

const user = (text: string): ConversationEvent => ({ kind: "user", text });
const tool = (name: string, result: Record<string, unknown>, ok = true): ConversationEvent => ({
  kind: "tool",
  name,
  input: {},
  ok,
  result,
});
const preview = (id = "cnf_1") =>
  tool("preview_order", { confirmation_id: id, expires_at: "2026-12-27T10:05:00Z", total: 300 });
const placeError = (code: string) => tool("place_order", { error: { code } }, false);
const card = (events: ConversationEvent[], handEdited = false) => {
  const c = previewCardFromEvents(events, { handEdited });
  return c && `${c.step}/${c.status}`;
};

describe("previewCard", () => {
  it("shows nothing before a preview", () => {
    expect(card([user("biryani")])).toBeNull();
  });

  it("is open right after a preview", () => {
    expect(card([user("biryani"), preview()])).toBe("confirm/open");
  });

  it("goes stale when the cart changes after the preview ('make it two')", () => {
    expect(card([preview(), user("make it two"), tool("update_cart_item", { cart: {} })])).toBe(
      "confirm/stale",
    );
  });

  it("goes stale after a hand edit with the cart buttons", () => {
    expect(card([preview()], true)).toBe("confirm/stale");
  });

  it("shows the separate second step for high-value orders", () => {
    expect(card([preview(), user("yes"), placeError("HIGH_VALUE_CONFIRMATION_REQUIRED")])).toBe(
      "high_value/open",
    );
  });

  it("is expired when the server says so", () => {
    expect(card([preview(), user("yes"), placeError("CONFIRMATION_EXPIRED")])).toBe(
      "confirm/expired",
    );
  });

  it("disappears once the order is placed", () => {
    expect(card([preview(), user("yes"), tool("place_order", { order_id: "o1" })])).toBeNull();
  });

  it("stays open while the preview is still valid (a reply that changed nothing)", () => {
    expect(card([preview(), user("make it two"), tool("view_cart", { cart: {} })])).toBe(
      "confirm/open",
    );
  });

  it("stays on step 2 after the server asked for the second confirmation", () => {
    const events = [
      preview(),
      user("yes"),
      placeError("HIGH_VALUE_CONFIRMATION_REQUIRED"),
      user("what is the total?"),
    ];
    expect(card(events)).toBe("high_value/open");
  });

  it("a newer preview replaces a stale one", () => {
    const events = [preview("a"), tool("add_to_cart", { cart: {} }), preview("b")];
    expect(previewCardFromEvents(events, { handEdited: false })?.preview.confirmation_id).toBe("b");
  });
});

describe("countdown", () => {
  it("counts whole seconds and never goes below zero", () => {
    const expires = "2026-12-27T10:05:00Z";
    expect(secondsLeft(expires, Date.parse("2026-12-27T10:00:28Z"))).toBe(272);
    expect(secondsLeft(expires, Date.parse("2026-12-27T10:06:00Z"))).toBe(0);
    expect(clock(272)).toBe("4:32");
    expect(clock(9)).toBe("0:09");
  });
});

describe("errorHelp", () => {
  it("gives the opening time and open alternatives for a closed restaurant", () => {
    const help = errorHelp({
      code: "RESTAURANT_CLOSED",
      message: "x",
      details: { opens_at: "2026-12-27T12:30:00Z" },
    });
    expect(help.text).toContain(formatOpening("2026-12-27T12:30:00Z"));
    expect(help.steps[0]?.label).toBe("Show open restaurants");
  });

  it("asks before replacing the cart", () => {
    const help = errorHelp({ code: "RESTAURANT_MISMATCH", message: "x" });
    expect(help.steps.map((s) => s.label)).toEqual(["Yes, replace my cart", "Keep my cart"]);
  });

  it("shows the limit and offers cheaper choices", () => {
    const help = errorHelp({
      code: "OVER_MAX_TOTAL",
      message: "x",
      details: { total: 460, max_total: 400 },
    });
    expect(help.text).toContain("₹460");
    expect(help.text).toContain("₹400");
    expect(help.steps[0]?.message).toBe("Show me cheaper choices under ₹400");
  });

  it("offers a refresh for expired or stale previews", () => {
    for (const code of ["CONFIRMATION_EXPIRED", "CONFIRMATION_NOT_FOUND", "PREVIEW_STALE"]) {
      expect(errorHelp({ code, message: "x" }).steps[0]?.label).toBe("Refresh preview");
    }
  });

  it("speaks to the user about unsafe dishes", () => {
    const help = errorHelp({
      code: "ALLERGEN_CONFLICT",
      message: "Contains peanut, which the user is allergic to.",
    });
    expect(help.text).toBe(
      "Contains peanut, which you are allergic to. It was kept out of your cart.",
    );
  });

  it("falls back to the server's message for unknown codes", () => {
    const help = errorHelp({ code: "SOMETHING_NEW", message: "Server says no." });
    expect(help.text).toBe("Server says no.");
    expect(help.steps[0]?.label).toBe("Try again");
  });
});
