import { describe, expect, it } from "vitest";
import { capFromNameOnly, type Extraction } from "../lib/agent/extract";

const form = (restaurant_name: string | null, max_total: number | null): Extraction => ({
  is_order_request: true,
  food_anchor: "biryani",
  cuisine: null,
  restaurant_name,
  max_total,
  max_eta: null,
  spice: null,
  quantity: null,
  refers_to_previous: false,
});

describe("capFromNameOnly", () => {
  it("drops a cap that is only the number in the restaurant's name (intent 50)", () => {
    const text = "biryani from Masala Point 100";
    expect(capFromNameOnly(form("Masala Point 100", 100), text)).toBe(true);
  });

  it("also when the model drops the number from the name (what Gemini did, 5 of 5)", () => {
    const text = "biryani from Masala Point 100";
    expect(capFromNameOnly(form("Masala Point", 100), text)).toBe(true);
    expect(capFromNameOnly(form("masala point", 100), "Biryani from MASALA POINT 100")).toBe(true);
    expect(capFromNameOnly(form("Masala Point", 100), "Masala Point 100 under 100")).toBe(false);
    expect(capFromNameOnly(form("Masala Point", 100), "biryani from Masala Point under 100")).toBe(
      false,
    );
  });

  it("keeps a cap the user also wrote as a price", () => {
    const name = "Masala Point 100";
    for (const text of [
      "biryani from Masala Point 100 under 100",
      "Masala Point 100 se biryani, ₹100 tak",
      "biryani from Masala Point 100 for 100 rs",
      "Masala Point 100, budget 100",
      "Masala Point 100 se kuch 100 ke andar",
    ]) {
      expect(capFromNameOnly(form(name, 100), text), text).toBe(false);
    }
  });

  it("keeps a cap that is not in the name", () => {
    expect(capFromNameOnly(form("Masala Point 100", 300), "Masala Point 100 under 300")).toBe(
      false,
    );
    expect(capFromNameOnly(form(null, 300), "biryani under 300")).toBe(false);
  });

  it("matches whole numbers only", () => {
    expect(capFromNameOnly(form("Masala Point 1000", 100), "Masala Point 1000")).toBe(false);
  });

  it("does nothing without a cap", () => {
    expect(capFromNameOnly(form("Masala Point 100", null), "Masala Point 100")).toBe(false);
  });
});
