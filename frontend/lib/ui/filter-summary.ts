/**
 * Plain words for the safety filters the server applied: the "Filtered for you" line above search
 * results and menus, and why one dish is blocked. Built only from fields the API returns
 * (applied_profile_filters, hidden_matches, blocked_reasons). No imports, so it is easy to test.
 */
type Filters = { diet: string; allergens: string[]; open_now?: boolean };
type Hidden = { by_diet: number; by_allergens: number; closed_restaurants: number };

const DIET_RULE: Record<string, string> = {
  veg: "Veg only",
  jain: "Jain only",
  eggetarian: "Veg or egg only",
  nonveg: "",
};

/** "Veg only · no peanut, tree nut · open now", or "" when nothing is filtered. */
export function filterRules(filters: Filters): string {
  return [
    DIET_RULE[filters.diet] ?? "",
    filters.allergens.length ? `no ${filters.allergens.map(allergenWord).join(", ")}` : "",
    filters.open_now ? "open now" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "7 dishes hidden for your diet, 2 for allergies, 3 closed restaurants", or "". */
export function hiddenSummary(hidden: Hidden): string {
  const parts = [
    hidden.by_diet &&
      `${hidden.by_diet} ${plural(hidden.by_diet, "dish", "dishes")} hidden for your diet`,
    hidden.by_allergens && `${hidden.by_allergens} for your allergies`,
    hidden.closed_restaurants &&
      `${hidden.closed_restaurants} closed ${plural(hidden.closed_restaurants, "restaurant", "restaurants")}`,
  ];
  return parts.filter(Boolean).join(", ");
}

/**
 * A dish's block reason, addressed to the user. The server writes it for an agent
 * ("…the user's diet is veg"); this turns it into "…your diet is veg".
 */
export function plainBlockReason(message: string): string {
  return message
    .replace(/the user is allergic to/gi, "you are allergic to")
    .replace(/the user's/gi, "your")
    .replace(/the user/gi, "you")
    .replace(/\ba (egg|nonveg)\b/gi, "an $1")
    .replace(/\ban nonveg\b/gi, "a non-veg");
}

export function allergenWord(allergen: string): string {
  return allergen.replace("_", " ");
}

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}
