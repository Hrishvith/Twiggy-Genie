import { describe, expect, it } from "vitest";
import { refusalText, traceDetails, traceLabel } from "../lib/ui/trace-label";

const cart = (items: { dish_id: string; name: string; quantity: number }[], total: number) => ({
  cart: { items, total },
});

describe("traceLabel", () => {
  it("search: query and filters in words, and how many were found", () => {
    const label = traceLabel(
      "search_restaurants",
      { query: "masala dosa", cuisine: "South Indian", max_price: 300, spice_max: 2 },
      { restaurants: [{}, {}, {}] },
    );
    expect(label.action).toBe("Searched “masala dosa” · South Indian · under ₹300 · spice ≤ 2");
    expect(label.outcome).toBe("Found 3 restaurants");
  });

  it("add_to_cart: names the dish from the returned cart, not the id", () => {
    const label = traceLabel(
      "add_to_cart",
      { dish_id: "D2101", quantity: 2 },
      cart([{ dish_id: "D2101", name: "Masala Dosa", quantity: 2 }], 544),
    );
    expect(label).toEqual({ action: "Add 2 × Masala Dosa", outcome: "Cart: 2 items · ₹544" });
  });

  it("falls back to the dish id while the call is running", () => {
    expect(traceLabel("add_to_cart", { dish_id: "D0001", quantity: 1 }, undefined)).toEqual({
      action: "Add 1 × D0001",
      outcome: undefined,
    });
  });

  it("update_cart_item: quantity 0 reads as a removal", () => {
    const label = traceLabel("update_cart_item", { dish_id: "D0001", quantity: 0 }, cart([], 0));
    expect(label).toEqual({ action: "Remove D0001", outcome: "Cart is empty" });
  });

  it("preview_order: cap, total, ETA and the high-value warning", () => {
    const label = traceLabel(
      "preview_order",
      { max_total: 3000 },
      { total: 2720, eta_minutes: 28, requires_high_value_confirmation: true },
    );
    expect(label.action).toBe("Prepared the order preview (cap ₹3,000)");
    expect(label.outcome).toBe("₹2,720 · about 28 min · needs a second yes (over ₹2,000)");
  });

  it("place_order and track_order: statuses in plain words", () => {
    expect(
      traceLabel(
        "place_order",
        { confirmation_id: "x" },
        { order_id: "o", status: "PLACED", eta_minutes: 27 },
      ).outcome,
    ).toBe("Order placed · arrives in about 27 min");
    expect(
      traceLabel("place_order", {}, { order_id: "o", status: "PLACED", already_placed: true })
        .outcome,
    ).toBe("Already placed: same order, no duplicate");
    expect(
      traceLabel("track_order", {}, { status: "OUT_FOR_DELIVERY", eta_remaining_minutes: 9 })
        .outcome,
    ).toBe("out for delivery · about 9 min left");
  });

  it("refusals read as plain sentences; unknown codes keep the server's message", () => {
    expect(refusalText("USER_HAS_NOT_CONFIRMED", "The user has not said yes")).toBe(
      "Held until you say yes: Genie never orders without it",
    );
    expect(refusalText("DIET_CONFLICT", "x")).toBe("Refused: doesn't fit your diet");
    expect(refusalText("SOMETHING_NEW", "Server says why")).toBe("Server says why");
  });

  it("an unknown tool shows its own name", () => {
    expect(traceLabel("some_new_tool", {}, {})).toEqual({ action: "some_new_tool" });
  });
});

describe("traceDetails: plain lines, never JSON", () => {
  it("search lists restaurants and what was left out for the user's safety", () => {
    const lines = traceDetails("search_restaurants", {
      restaurants: [
        { name: "Sweet Corner 85", cuisine: "South Indian", rating: 4.6, eta_minutes: 25 },
      ],
      hidden_matches: { by_diet: 3, by_allergens: 0, closed_restaurants: 1 },
    });
    expect(lines).toEqual([
      "Sweet Corner 85 · South Indian · ★4.6 · about 25 min",
      "Left out for you: 3 not for your diet, 1 closed restaurant",
    ]);
  });

  it("cart tools list the lines, the total and any warnings", () => {
    const lines = traceDetails("add_to_cart", {
      cart: {
        items: [{ dish_id: "D1", name: "Masala Dosa", quantity: 2, line_total: 544 }],
        total: 544,
        warnings: ["Over your usual budget"],
      },
    });
    expect(lines).toEqual(["2 × Masala Dosa · ₹544", "Total ₹544", "Over your usual budget"]);
  });

  it("a refusal shows the server's safe next step", () => {
    expect(
      traceDetails("add_to_cart", undefined, {
        code: "ALLERGEN_CONFLICT",
        hint: "Search for a soy-free alternative",
      }),
    ).toEqual(["Next step: Search for a soy-free alternative"]);
  });

  it("nothing to add means no Details link", () => {
    expect(traceDetails("view_cart", { cart: { items: [], total: 0 } })).toEqual([]);
    expect(traceDetails("some_new_tool", { anything: 1 })).toEqual([]);
  });

  it("no line is ever raw JSON", () => {
    const lines = traceDetails("place_order", { order_id: "5ce93017-d421", status: "PLACED" });
    expect(lines).toEqual(["Order 5ce93017 · placed"]);
    expect(lines.join("")).not.toMatch(/[{}"]/);
  });
});
