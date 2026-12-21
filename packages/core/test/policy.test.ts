import { describe, expect, it } from "vitest";
import { type Allergen, checkDish, type Diet, type DishFacts } from "../src";
import { dishes } from "./data";

const facts = (dish: (typeof dishes)[number]): DishFacts => ({
  vegType: dish.veg_type,
  jainFriendly: dish.jain_friendly,
  allergens: dish.allergens,
});
const allowed = (diet: Diet, allergens: Allergen[] = []) =>
  dishes.filter((dish) => checkDish(facts(dish), { diet, allergens }).ok);

describe("diet", () => {
  it("blocks every Chocolate Brownie for veg, allows it for eggetarian", () => {
    const brownies = dishes.filter((dish) => dish.name.startsWith("Chocolate Brownie"));
    expect(brownies.length).toBeGreaterThan(0);
    for (const brownie of brownies) {
      const veg = checkDish(facts(brownie), { diet: "veg", allergens: [] });
      expect(veg.reasons.map((reason) => reason.code)).toEqual(["DIET_CONFLICT"]);
      expect(checkDish(facts(brownie), { diet: "eggetarian", allergens: [] }).ok).toBe(true);
    }
  });

  it("allows exactly the expected number of real dishes per diet", () => {
    expect(allowed("veg")).toHaveLength(2032);
    expect(allowed("eggetarian")).toHaveLength(2032 + 193);
    expect(allowed("nonveg")).toHaveLength(3000);
    expect(allowed("jain")).toHaveLength(768);
  });

  it("does not trust a jain flag on a non-veg dish", () => {
    const badRow: DishFacts = { vegType: "nonveg", jainFriendly: true, allergens: [] };
    expect(checkDish(badRow, { diet: "jain", allergens: [] }).ok).toBe(false);
  });
});

describe("allergens", () => {
  it("never lets a dish through that lists one of the user's allergens", () => {
    for (const dish of allowed("nonveg", ["peanut", "dairy"])) {
      expect(dish.allergens).not.toContain("peanut");
      expect(dish.allergens).not.toContain("dairy");
    }
  });

  it("reports diet and allergen problems together", () => {
    const dish: DishFacts = { vegType: "egg", jainFriendly: false, allergens: ["egg", "dairy"] };
    const { ok, reasons } = checkDish(dish, { diet: "veg", allergens: ["egg"] });
    expect(ok).toBe(false);
    expect(reasons.map((reason) => reason.code)).toEqual(["DIET_CONFLICT", "ALLERGEN_CONFLICT"]);
  });
});
