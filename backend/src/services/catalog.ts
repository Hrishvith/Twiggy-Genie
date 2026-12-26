/**
 * Search and menus. Search stays inside the user's city and hides dishes the user must not eat,
 * then says how many it hid and why, so an agent can explain "nothing safe matched" honestly.
 *
 * Matching runs in TypeScript over the city's ~500 dishes: small enough to be fast, and the
 * rules stay readable and unit-tested (see core/textmatch.ts).
 */
import {
  bestWordScore,
  checkDish,
  phraseSimilarity,
  queryWords,
  WORD_MATCH_THRESHOLD,
} from "@twiggy/core";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { dishes, restaurants } from "../db/schema";
import { AppError } from "../errors";
import type { Ctx } from "./context";
import { loadEater, profileFilters } from "./eater";
import { type DishRow, presentDish, presentRestaurant, type RestaurantRow } from "./present";

export const searchInput = z.object({
  query: z
    .string()
    .max(200)
    .optional()
    .describe('Dish, cuisine or restaurant name, e.g. "paneer biryani" or "Dosa Junction 7"'),
  cuisine: z
    .string()
    .max(50)
    .optional()
    .describe(
      "Exact cuisine: South Indian, North Indian, Chinese, Biryani, Street Food, Healthy, Seafood or Desserts",
    ),
  veg_only: z.boolean().optional().describe("Only veg dishes (the user's diet applies anyway)"),
  max_price: z.number().int().positive().optional().describe("Highest price per dish, rupees"),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: z.number().int().positive().optional().describe("Latest delivery, minutes"),
  spice_min: z.number().int().min(0).max(5).optional().describe("0 = not spicy, 5 = very spicy"),
  spice_max: z.number().int().min(0).max(5).optional(),
  open_now: z.boolean().default(true).describe("Only restaurants taking orders now"),
  limit: z.number().int().min(1).max(20).default(10),
});
export type SearchInput = z.infer<typeof searchInput>;

/** A whole query this close to a restaurant's name means "this restaurant". */
const NAME_MATCH = 0.8;
/** Shown as "did you mean" when nothing matched by name. */
const CLOSE_NAME = 0.2;
const DISHES_PER_RESTAURANT = 3;

export async function searchRestaurants(ctx: Ctx, userId: string, input: SearchInput) {
  const eater = await loadEater(ctx.db, userId);
  const rows = await ctx.db
    .select()
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(restaurants.city, eater.city));

  const words = queryWords(input.query ?? "");
  // A query word that matches nothing in this city ("office", "spicy") must not wipe out every
  // result. We ignore it and report it, so the agent can see what was not understood.
  const usefulWords = words.filter((word) =>
    rows.some(({ dishes: dish, restaurants: r }) => wordScore(word, dish, r) > 0),
  );
  const namedRestaurants = new Set(
    rows
      .map(({ restaurants: r }) => r)
      .filter((r) => input.query && phraseSimilarity(input.query, r.name) >= NAME_MATCH)
      .map((r) => r.id),
  );
  const nothingUnderstood = words.length > 0 && usefulWords.length === 0 && !namedRestaurants.size;

  const hidden = { diet: 0, allergens: 0, closed: 0 };
  const byRestaurant = new Map<string, { restaurant: RestaurantRow; matches: ScoredDish[] }>();

  for (const { dishes: dish, restaurants: restaurant } of nothingUnderstood ? [] : rows) {
    const score = namedRestaurants.has(restaurant.id)
      ? 1
      : matchScore(usefulWords, dish, restaurant);
    if (score === 0 || !passesFilters(input, dish, restaurant)) continue;

    const presented = presentDish(dish, restaurant, eater);
    if (input.max_eta_minutes && presented.eta_minutes > input.max_eta_minutes) continue;

    const { reasons } = checkDish(dish, eater);
    if (reasons.length > 0) {
      if (reasons.some((reason) => reason.code === "DIET_CONFLICT")) hidden.diet++;
      if (reasons.some((reason) => reason.code === "ALLERGEN_CONFLICT")) hidden.allergens++;
      continue;
    }

    const entry = byRestaurant.get(restaurant.id) ?? { restaurant, matches: [] };
    entry.matches.push({ score, dish: presented });
    byRestaurant.set(restaurant.id, entry);
  }

  const results = [];
  for (const { restaurant, matches } of byRestaurant.values()) {
    const presented = presentRestaurant(ctx, restaurant, eater);
    if (input.open_now && !presented.accepting_orders) {
      hidden.closed++;
      continue;
    }
    matches.sort((a, b) => b.score - a.score || b.dish.rating - a.dish.rating);
    const top = matches.slice(0, DISHES_PER_RESTAURANT).map(({ dish }) => dish);
    results.push({
      score: matches[0]!.score,
      restaurant: {
        ...presented,
        eta_minutes: Math.min(...top.map((dish) => dish.eta_minutes)),
        matching_dish_count: matches.length,
        top_matching_dishes: top,
      },
    });
  }
  results.sort((a, b) => b.score - a.score || b.restaurant.rating - a.restaurant.rating);

  // A restaurant the user named but which is not taking orders: say it is closed (and when it
  // opens), so no agent tells the user it does not exist.
  const closedNamed = [...namedRestaurants].flatMap((id) => {
    const row = rows.find(({ restaurants: r }) => r.id === id)!.restaurants;
    const presented = presentRestaurant(ctx, row, eater);
    return presented.accepting_orders
      ? []
      : [{ id: row.id, name: row.name, opens_at: presented.opens_at }];
  });

  return {
    restaurants: results.slice(0, input.limit).map(({ restaurant }) => restaurant),
    closed_named_restaurants: input.open_now ? closedNamed : [],
    applied_profile_filters: { ...profileFilters(eater), open_now: input.open_now },
    hidden_matches: {
      by_diet: hidden.diet,
      by_allergens: hidden.allergens,
      closed_restaurants: hidden.closed,
    },
    ignored_query_words: words.filter((word) => !usefulWords.includes(word)),
    did_you_mean: namedRestaurants.size ? [] : closeNames(input.query, rows),
  };
}

export async function getMenu(ctx: Ctx, userId: string, restaurantId: string, onlySafe = false) {
  const eater = await loadEater(ctx.db, userId);
  const restaurant = await findRestaurant(ctx, restaurantId);
  const menu = await ctx.db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurant.id))
    .orderBy(dishes.id);
  const presented = menu.map((dish) => presentDish(dish, restaurant, eater));
  return {
    restaurant: presentRestaurant(ctx, restaurant, eater),
    dishes: onlySafe ? presented.filter((dish) => dish.safe_for_you) : presented,
    applied_profile_filters: profileFilters(eater),
  };
}

export async function findRestaurant(ctx: Ctx, restaurantId: string) {
  const [restaurant] = await ctx.db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId.trim().toUpperCase()));
  if (!restaurant) {
    throw new AppError(
      404,
      "NOT_FOUND",
      `No restaurant with id ${restaurantId}.`,
      "Use search_restaurants to find restaurant ids. Ids look like R001.",
    );
  }
  return restaurant;
}

interface ScoredDish {
  score: number;
  dish: ReturnType<typeof presentDish>;
}

/** Dish name counts fully, cuisine a bit less: "biryani" should prefer the dish itself. */
function wordScore(word: string, dish: DishRow, restaurant: RestaurantRow): number {
  const score = Math.max(
    bestWordScore(word, dish.name),
    0.9 * bestWordScore(word, restaurant.cuisine),
  );
  return score >= WORD_MATCH_THRESHOLD ? score : 0;
}

/** Every useful word must match; the score is their average. No words: everything matches. */
function matchScore(words: string[], dish: DishRow, restaurant: RestaurantRow): number {
  if (words.length === 0) return 0.5;
  const scores = words.map((word) => wordScore(word, dish, restaurant));
  return scores.includes(0) ? 0 : scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

function passesFilters(input: SearchInput, dish: DishRow, restaurant: RestaurantRow): boolean {
  if (input.cuisine && input.cuisine.trim().toLowerCase() !== restaurant.cuisine.toLowerCase()) {
    return false;
  }
  if (input.veg_only && dish.vegType !== "veg") return false;
  if (input.max_price !== undefined && dish.price > input.max_price) return false;
  if (input.min_rating !== undefined && restaurant.rating < input.min_rating) return false;
  if (input.spice_min !== undefined && dish.spiceLevel < input.spice_min) return false;
  if (input.spice_max !== undefined && dish.spiceLevel > input.spice_max) return false;
  return true;
}

function closeNames(query: string | undefined, rows: { restaurants: RestaurantRow }[]) {
  if (!query) return [];
  const unique = new Map(rows.map(({ restaurants: r }) => [r.id, r]));
  return [...unique.values()]
    .map((r) => ({ id: r.id, name: r.name, similarity: phraseSimilarity(query, r.name) }))
    .filter((r) => r.similarity >= CLOSE_NAME)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3)
    .map(({ id, name }) => ({ id, name }));
}
