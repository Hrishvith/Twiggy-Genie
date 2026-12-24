/**
 * The cart: one per user, one restaurant at a time. Every change runs inside a transaction that
 * locks the user's cart row, and bumps `version`, which makes any earlier preview unusable.
 *
 * The safety rules (diet, allergens, closed restaurant) are checked here when a dish goes in, and
 * checked again at preview and at place, because the profile or the restaurant may change.
 */
import {
  availability,
  type BlockReason,
  checkDish,
  distanceKm,
  etaMinutes,
  priceCart,
} from "@twiggy/core";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { cartItems, carts, dishes, restaurants } from "../db/schema";
import { AppError } from "../errors";
import type { Conn, Ctx } from "./context";
import { type Eater, loadEater } from "./eater";
import { type DishRow, presentRestaurant, type RestaurantRow } from "./present";

export const MAX_QUANTITY = 20;

export const addToCartInput = z.object({
  dish_id: z.string().min(1).max(20).describe("Dish id from get_menu or search, e.g. D0001"),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
  replace_cart: z
    .boolean()
    .default(false)
    .describe("Empty a cart from another restaurant first. Ask the user before using it."),
});

export const updateCartItemInput = z.object({
  dish_id: z.string().min(1).max(20).describe("A dish id already in the cart"),
  quantity: z.number().int().min(0).max(MAX_QUANTITY).describe("New quantity; 0 removes it"),
});

type CartRow = typeof carts.$inferSelect;

/**
 * `addedBy`: a friend's name when the dish comes in through a group-order link (services/group.ts).
 * Every check below is still against the host's profile: the cart is the host's.
 */
export async function addToCart(
  ctx: Ctx,
  userId: string,
  input: z.infer<typeof addToCartInput>,
  addedBy: string | null = null,
) {
  return ctx.db.transaction(async (tx) => {
    const eater = await loadEater(tx, userId);
    const cart = await lockCart(tx, userId);
    const { dish, restaurant } = await findDish(tx, input.dish_id);

    assertDishAllowed(dish, eater);
    assertAcceptingOrders(ctx, restaurant);

    const lines = await tx.select().from(cartItems).where(eq(cartItems.cartId, cart.id));
    const fromOtherRestaurant = cart.restaurantId !== restaurant.id && lines.length > 0;
    if (fromOtherRestaurant && !input.replace_cart) {
      throw new AppError(
        409,
        "RESTAURANT_MISMATCH",
        "The cart already has dishes from another restaurant.",
        "Ask the user whether to start a new cart, then call again with replace_cart=true.",
        { cart_restaurant_id: cart.restaurantId },
      );
    }
    if (fromOtherRestaurant) await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));

    const line = fromOtherRestaurant ? undefined : lines.find((l) => l.dishId === dish.id);
    const existing = line?.qty ?? 0;
    const quantity = existing + input.quantity;
    const names = line?.addedBy ?? [];
    const by = addedBy && !names.includes(addedBy) ? [...names, addedBy] : names;
    if (quantity > MAX_QUANTITY) {
      throw new AppError(
        422,
        "QUANTITY_LIMIT",
        `At most ${MAX_QUANTITY} of one dish (the cart already has ${existing}).`,
      );
    }

    await tx
      .insert(cartItems)
      .values({ cartId: cart.id, dishId: dish.id, qty: quantity, addedBy: by })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { qty: quantity, addedBy: by },
      });
    await touchCart(ctx, tx, cart, restaurant.id);
    return buildCartView(ctx, tx, userId);
  });
}

export async function updateCartItem(
  ctx: Ctx,
  userId: string,
  input: z.infer<typeof updateCartItemInput>,
) {
  return ctx.db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const dishId = input.dish_id.trim().toUpperCase();
    const where = and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishId));
    const [line] = await tx.select().from(cartItems).where(where);
    if (!line) {
      throw new AppError(
        404,
        "NOT_IN_CART",
        `Dish ${dishId} is not in the cart.`,
        "Call view_cart to see the dish ids in the cart, or add_to_cart to add a new dish.",
      );
    }

    if (input.quantity === 0) {
      await tx.delete(cartItems).where(where);
    } else {
      // Asking for more of a dish is a new decision: check it against today's profile.
      const { dish, restaurant } = await findDish(tx, dishId);
      if (input.quantity > line.qty) {
        assertDishAllowed(dish, await loadEater(tx, userId));
        assertAcceptingOrders(ctx, restaurant);
      }
      await tx.update(cartItems).set({ qty: input.quantity }).where(where);
    }

    const [left] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(cartItems)
      .where(eq(cartItems.cartId, cart.id));
    await touchCart(ctx, tx, cart, left?.count ? cart.restaurantId : null);
    return buildCartView(ctx, tx, userId);
  });
}

export async function clearCart(ctx: Ctx, userId: string) {
  return ctx.db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    await emptyCart(ctx, tx, cart);
    return buildCartView(ctx, tx, userId);
  });
}

export async function viewCart(ctx: Ctx, userId: string) {
  return buildCartView(ctx, ctx.db, userId);
}

// ---- Shared with checkout ----

/** Gets the user's cart, creating it if needed, and locks it until the transaction ends. */
export async function lockCart(tx: Conn, userId: string): Promise<CartRow> {
  await tx.insert(carts).values({ userId }).onConflictDoNothing({ target: carts.userId });
  const [cart] = await tx.select().from(carts).where(eq(carts.userId, userId)).for("update");
  return cart!;
}

/** Also ends a group order: the share link stops working once the cart is empty. */
export async function emptyCart(ctx: Ctx, tx: Conn, cart: CartRow) {
  await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  await touchCart(ctx, tx, cart, null);
  await tx.update(carts).set({ shareCodeHash: null }).where(eq(carts.id, cart.id));
}

export function assertDishAllowed(dish: DishRow, eater: Eater) {
  const { ok, reasons } = checkDish(dish, eater);
  if (!ok) throw dishRefusal(dish, reasons);
}

export function dishRefusal(dish: { id: string; name: string }, reasons: BlockReason[]) {
  return new AppError(
    422,
    reasons[0]?.code ?? "DIET_CONFLICT",
    `${dish.name} (${dish.id}) is not safe for this user. ${reasons.map((r) => r.message).join(" ")}`,
    "Do not add it. Tell the user why, and offer a safe alternative: get_menu with only_safe=true, or search_restaurants.",
    { dish_id: dish.id, reasons },
  );
}

export function assertAcceptingOrders(ctx: Ctx, restaurant: RestaurantRow) {
  const now = ctx.now();
  const { accepting_orders, opens_at } = availability(
    restaurant,
    now,
    ctx.config.ENFORCE_OPEN_HOURS,
  );
  if (!accepting_orders) throw closedRefusal(restaurant, opens_at);
}

export function closedRefusal(restaurant: { id: string; name: string }, opensAt: string | null) {
  const when = opensAt ? ` It opens again at ${formatIst(opensAt)} IST.` : " It is closed today.";
  return new AppError(
    422,
    "RESTAURANT_CLOSED",
    `${restaurant.name} is not taking orders right now.${when}`,
    "Offer an open restaurant instead (search_restaurants returns only open ones by default).",
    { restaurant_id: restaurant.id, opens_at: opensAt },
  );
}

/**
 * Everything about the current cart, freshly computed. Problems that appeared after a dish was
 * added (profile changed, restaurant closed) show up in `warnings` and will block the preview.
 */
export async function buildCartView(ctx: Ctx, conn: Conn, userId: string) {
  const eater = await loadEater(conn, userId);
  const [cart] = await conn.select().from(carts).where(eq(carts.userId, userId));
  const lines = cart
    ? await conn
        .select()
        .from(cartItems)
        .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
        .where(eq(cartItems.cartId, cart.id))
        .orderBy(dishes.id)
    : [];
  const [restaurant] = cart?.restaurantId
    ? await conn.select().from(restaurants).where(eq(restaurants.id, cart.restaurantId))
    : [];

  const items = lines.map(({ cart_items: line, dishes: dish }) => {
    const { ok, reasons } = checkDish(dish, eater);
    return {
      dish_id: dish.id,
      name: dish.name,
      unit_price: dish.price,
      quantity: line.qty,
      line_total: dish.price * line.qty,
      veg_type: dish.vegType,
      spice_level: dish.spiceLevel,
      allergens: dish.allergens,
      prep_minutes: dish.prepMinutes,
      safe_for_you: ok,
      blocked_reasons: reasons,
      added_by: line.addedBy,
    };
  });
  const prices = items.map((item) => ({ price: item.unit_price, quantity: item.quantity }));
  const { subtotal, deliveryFee, total } = priceCart(prices, ctx.config.DELIVERY_FEE);
  const presented = restaurant ? presentRestaurant(ctx, restaurant, eater) : null;

  const warnings: string[] = [];
  for (const item of items.filter((i) => !i.safe_for_you)) {
    warnings.push(`${item.name} (${item.dish_id}) is no longer safe for this user; remove it.`);
  }
  if (presented && !presented.accepting_orders) {
    warnings.push(`${presented.name} is not taking orders right now.`);
  }
  if (restaurant && restaurant.city !== eater.city) {
    warnings.push(`${restaurant.name} is in ${restaurant.city}, not the user's city.`);
  }
  if (eater.defaultBudget !== null && total > eater.defaultBudget) {
    warnings.push(`Total ₹${total} is above the user's usual budget of ₹${eater.defaultBudget}.`);
  }

  return {
    restaurant: presented,
    shared: Boolean(cart?.shareCodeHash),
    items,
    subtotal,
    delivery_fee: deliveryFee,
    total,
    eta_minutes: restaurant
      ? etaMinutes(
          items.map((item) => item.prep_minutes),
          distanceKm(restaurant, eater),
        )
      : null,
    version: cart?.version ?? 0,
    warnings,
  };
}

// ---- Private helpers ----

async function findDish(conn: Conn, dishId: string) {
  const [row] = await conn
    .select()
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId.trim().toUpperCase()));
  if (!row) {
    throw new AppError(
      404,
      "NOT_FOUND",
      `No dish with id ${dishId}.`,
      "Use get_menu to find dish ids. Ids look like D0001.",
    );
  }
  return { dish: row.dishes, restaurant: row.restaurants };
}

async function touchCart(ctx: Ctx, tx: Conn, cart: CartRow, restaurantId: string | null) {
  await tx
    .update(carts)
    .set({ restaurantId, version: cart.version + 1, updatedAt: ctx.now() })
    .where(eq(carts.id, cart.id));
}

function formatIst(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });
}
