/**
 * The food-safety rule: may this user have this dish?
 * Used by menu display, add_to_cart, preview_order and place_order, so every client
 * (Genie, Claude, the graders' agent) gets the same answer.
 */
import type { Allergen, Diet, VegType } from "./types";

export interface DishFacts {
  vegType: VegType;
  jainFriendly: boolean;
  allergens: Allergen[];
}

export interface EaterProfile {
  diet: Diet;
  allergens: Allergen[];
}

export interface BlockReason {
  code: "DIET_CONFLICT" | "ALLERGEN_CONFLICT";
  message: string;
}

export interface PolicyResult {
  ok: boolean;
  reasons: BlockReason[];
}

export function dietAllows(diet: Diet, dish: DishFacts): boolean {
  switch (diet) {
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "jain":
      // The data only marks veg dishes as jain-friendly; checking both guards against a bad row.
      return dish.jainFriendly && dish.vegType === "veg";
    case "nonveg":
      return true;
  }
}

/** Reports every reason, not just the first, so an agent can explain the refusal fully. */
export function checkDish(dish: DishFacts, profile: EaterProfile): PolicyResult {
  const reasons: BlockReason[] = [];

  if (!dietAllows(profile.diet, dish)) {
    const kind = profile.diet === "jain" ? "not jain-friendly" : `a ${dish.vegType} dish`;
    reasons.push({
      code: "DIET_CONFLICT",
      message: `This is ${kind}, but the user's diet is ${profile.diet}.`,
    });
  }

  const conflicts = dish.allergens.filter((allergen) => profile.allergens.includes(allergen));
  if (conflicts.length > 0) {
    reasons.push({
      code: "ALLERGEN_CONFLICT",
      message: `Contains ${conflicts.join(", ")}, which the user is allergic to.`,
    });
  }

  return { ok: reasons.length === 0, reasons };
}
