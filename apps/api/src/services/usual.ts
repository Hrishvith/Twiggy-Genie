/**
 * "Your usual": the restaurant this user orders from most, and the dish they order most there.
 * Offered only while it is still safe for today's profile (diet, allergies) and the restaurant
 * is taking orders. Otherwise we try the next one, so an unsafe or closed usual is never offered.
 *
 * Cancelled orders do not count. Only this user's orders are read (filtered by user_id).
 */
import { availability, checkDish } from "@twiggy/core";
import { and, desc, eq, ne } from "drizzle-orm";
import { dishes, orders, restaurants } from "../db/schema";
import type { Ctx } from "./context";
import { loadEater } from "./eater";
import { presentDish, presentRestaurant } from "./present";

/** How many recent orders we look at. */
const HISTORY = 50;

interface Tally {
  restaurantId: string;
  orders: number;
  dishes: Map<string, { orders: number; lastQuantity: number }>;
}

export async function usualOrder(ctx: Ctx, userId: string) {
  const rows = await ctx.db
    .select({ restaurantId: orders.restaurantId, items: orders.items })
    .from(orders)
    .where(and(eq(orders.userId, userId), ne(orders.status, "CANCELLED")))
    .orderBy(desc(orders.placedAt))
    .limit(HISTORY);
  if (rows.length === 0) {
    return { usual: null, reason: "No past orders yet.", skipped: [] };
  }

  const eater = await loadEater(ctx.db, userId);
  const skipped: string[] = [];
  for (const tally of rankRestaurants(rows)) {
    const [restaurant] = await ctx.db
      .select()
      .from(restaurants)
      .where(eq(restaurants.id, tally.restaurantId));
    if (!restaurant) continue;
    const open = availability(restaurant, ctx.now(), ctx.config.ENFORCE_OPEN_HOURS);
    if (!open.accepting_orders) {
      skipped.push(`${restaurant.name} is not taking orders right now.`);
      continue;
    }
    for (const [dishId, count] of rankDishes(tally)) {
      const [dish] = await ctx.db.select().from(dishes).where(eq(dishes.id, dishId));
      if (!dish) continue;
      if (!checkDish(dish, eater).ok) {
        skipped.push(`${dish.name} (${dish.id}) is no longer safe for this profile.`);
        continue;
      }
      return {
        usual: {
          restaurant: presentRestaurant(ctx, restaurant, eater),
          dish: presentDish(dish, restaurant, eater),
          times_ordered: count.orders,
          usual_quantity: count.lastQuantity,
        },
        reason: `Ordered ${count.orders} time(s) from ${restaurant.name}.`,
        skipped,
      };
    }
  }
  return { usual: null, reason: "No past order is safe and available right now.", skipped };
}

/** Restaurants by number of orders, most first. Rows come newest first, so ties go to the newest. */
export function rankRestaurants(rows: { restaurantId: string; items: unknown }[]): Tally[] {
  const byRestaurant = new Map<string, Tally>();
  for (const row of rows) {
    const tally = byRestaurant.get(row.restaurantId) ?? {
      restaurantId: row.restaurantId,
      orders: 0,
      dishes: new Map(),
    };
    tally.orders++;
    for (const item of row.items as { dish_id: string; quantity: number }[]) {
      const seen = tally.dishes.get(item.dish_id);
      // The first time we see a dish is its newest order: keep that quantity.
      tally.dishes.set(item.dish_id, {
        orders: (seen?.orders ?? 0) + 1,
        lastQuantity: seen?.lastQuantity ?? item.quantity,
      });
    }
    byRestaurant.set(row.restaurantId, tally);
  }
  // Array.sort is stable, so equal counts keep newest-first order.
  return [...byRestaurant.values()].sort((a, b) => b.orders - a.orders);
}

function rankDishes(tally: Tally) {
  return [...tally.dishes.entries()].sort((a, b) => b[1].orders - a[1].orders);
}
