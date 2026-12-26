import { describe, expect, it } from "vitest";
import { ALLERGENS, normaliseAllergens } from "../src";

describe("normaliseAllergens", () => {
  it.each([
    [["peanuts"], ["peanut"]],
    [["nuts"], ["peanut", "tree_nut"]],
    [["Tree Nuts"], ["tree_nut"]],
    [["tree-nut"], ["tree_nut"]],
    [["cashews", "ALMOND"], ["tree_nut"]],
    [["milk", "paneer", "curd"], ["dairy"]],
    [["wheat"], ["gluten"]],
    [["prawns"], ["shellfish"]],
    [["peanut butter"], ["peanut"]],
    [["Peanut allergy"], ["peanut"]],
    [["allergic to eggs"], ["egg"]],
    [["milk, soy and crab"], ["dairy", "soy", "shellfish"]],
    [[""], []],
    [[], []],
  ])("%j -> %j", (input, expected) => {
    expect(normaliseAllergens(input)).toEqual({ allergens: expected, unrecognised: [] });
  });

  it("keeps every official label as it is", () => {
    expect(normaliseAllergens([...ALLERGENS]).allergens).toEqual([...ALLERGENS]);
  });

  it("reports what it does not know instead of dropping it", () => {
    expect(normaliseAllergens(["fish and milk"])).toEqual({
      allergens: ["dairy"],
      unrecognised: ["fish"],
    });
    expect(normaliseAllergens(["sesame milk"]).unrecognised).toEqual(["sesame milk"]);
    expect(normaliseAllergens(["constructor"]).unrecognised).toEqual(["constructor"]);
  });
});

describe("Hindi allergy words", () => {
  it("maps them, and still reports words it does not know", () => {
    expect(normaliseAllergens(["doodh aur malai", "moongfali", "ande", "kekda"])).toEqual({
      allergens: ["dairy", "peanut", "egg", "shellfish"],
      unrecognised: [],
    });
    expect(normaliseAllergens(["gehun", "kuchbhi"]).unrecognised).toEqual(["kuchbhi"]);
  });
});
