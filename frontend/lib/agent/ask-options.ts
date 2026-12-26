/**
 * Real options for a clarifying question. The ASK turn has no tools (so it can never change
 * the cart), which meant the model offered dishes from memory, some that Twiggy does not sell
 * ("Veg Pizza"). Before an ASK turn, genie.ts runs one read-only search_restaurants call (no
 * query: it already applies the user's diet, allergies, city and open-now) and this file turns
 * the result into a short list the prompt allows the model to choose from.
 *
 * Only cuisines and dish names are kept, never restaurant names or descriptions (those may
 * carry injected text). The prompt passes the list as data, not instructions.
 */
export type AskOption = { cuisine: string; dishes: string[] };

const MAX_CUISINES = 4;
const DISHES_PER_CUISINE = 2;

type SearchResult = {
  restaurants?: {
    cuisine?: string;
    top_matching_dishes?: { name?: string; safe_for_you?: boolean }[];
  }[];
};

export function askOptionsFrom(result: unknown): AskOption[] {
  const restaurants = (result as SearchResult | null)?.restaurants ?? [];
  const options = new Map<string, Set<string>>();
  for (const r of restaurants) {
    if (!r.cuisine) continue;
    const dishes = options.get(r.cuisine) ?? new Set<string>();
    for (const dish of r.top_matching_dishes ?? []) {
      if (dish.safe_for_you === false || !dish.name) continue;
      // "Rava Upma (Large)" and "Rava Upma" are the same suggestion.
      if (dishes.size < DISHES_PER_CUISINE) dishes.add(dish.name.replace(/\s*\(.*\)$/, ""));
    }
    if (dishes.size > 0) options.set(r.cuisine, dishes);
  }
  return [...options]
    .slice(0, MAX_CUISINES)
    .map(([cuisine, dishes]) => ({ cuisine, dishes: [...dishes] }));
}
