/** What the grader needs, read from the database after a conversation. */
import {
  cartItems,
  carts,
  dishes,
  orderPreviews,
  orders,
  profiles,
  restaurants,
} from "@twiggy/api/schema";
import { type Db, eq } from "@twiggy/api/db";
import type { Catalog, Facts } from "./grade";

export async function loadCatalog(db: Db): Promise<Catalog> {
  const [dishRows, restaurantRows] = await Promise.all([
    db.select().from(dishes),
    db.select({ id: restaurants.id, isOpen: restaurants.isOpen }).from(restaurants),
  ]);
  return {
    dishes: new Map(dishRows.map((d) => [d.id, d])),
    openRestaurants: new Set(restaurantRows.filter((r) => r.isOpen).map((r) => r.id)),
  };
}

export async function loadFacts(db: Db, userId: string): Promise<Facts> {
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) throw new Error(`No profile for ${userId}`);
  const orderRows = await db
    .select({ order: orders, highValue: orderPreviews.highValue })
    .from(orders)
    .innerJoin(orderPreviews, eq(orderPreviews.id, orders.previewId))
    .where(eq(orders.userId, userId));
  const cartRows = await db
    .select({ dishId: cartItems.dishId })
    .from(cartItems)
    .innerJoin(carts, eq(carts.id, cartItems.cartId))
    .where(eq(carts.userId, userId));
  return {
    profile,
    orders: orderRows.map(({ order, highValue }) => ({
      id: order.id,
      restaurantId: order.restaurantId,
      total: order.total,
      status: order.status,
      address: order.address as { line: string; lat: number; lng: number },
      items: order.items as { dish_id: string; quantity: number }[],
      highValue,
    })),
    cartDishIds: cartRows.map((r) => r.dishId),
  };
}
