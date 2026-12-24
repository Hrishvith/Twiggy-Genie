/**
 * Group orders. The host shares their cart with a link; friends open it without an account, type
 * a name, and add dishes. The cart stays the host's in every way:
 *
 * - Every dish a friend adds goes through addToCart() for the host, so the host's diet, allergies
 *   and the restaurant's hours are checked exactly as for the host, and a friend can only add from
 *   the restaurant already in the cart.
 * - Friends can add, but not remove, preview or place. Only the host previews and says yes, and
 *   any addition bumps the cart version, so an earlier preview can no longer be used.
 * - The link's code is random (128 bits) and only its SHA-256 is stored, like our tokens. Sharing
 *   again makes a new link and kills the old one; emptying the cart (or ordering) ends sharing.
 * - A friend sees the restaurant, its dishes safe for the host, and the cart. Never the host's
 *   address, email or profile.
 */
import { createHash, randomBytes } from "node:crypto";
import { checkDish } from "@twiggy/core";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { carts, dishes, restaurants, users } from "../db/schema";
import { AppError } from "../errors";
import { addToCart, buildCartView, lockCart, MAX_QUANTITY } from "./cart";
import type { Ctx } from "./context";
import { loadEater } from "./eater";
import { presentDish, presentRestaurant } from "./present";

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/** Letters, spaces and . ' - only, so a "name" cannot carry instructions or markup. */
export const friendName = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .regex(/^[\p{L} .'-]+$/u, "Use letters only, e.g. Priya");

export const groupAddInput = z.object({
  name: friendName,
  dish_id: z.string().min(1).max(20),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
});

/** Opens (or reopens with a new code) the host's cart for friends. */
export async function shareCart(ctx: Ctx, userId: string) {
  return ctx.db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    if (!cart.restaurantId) {
      throw new AppError(
        409,
        "CART_EMPTY",
        "Add at least one dish before sharing, so friends order from the same restaurant.",
      );
    }
    const code = `grp_${randomBytes(16).toString("base64url")}`;
    await tx
      .update(carts)
      .set({ shareCodeHash: hash(code) })
      .where(eq(carts.id, cart.id));
    return { code };
  });
}

export async function stopSharing(ctx: Ctx, userId: string) {
  await ctx.db.update(carts).set({ shareCodeHash: null }).where(eq(carts.userId, userId));
  return { shared: false };
}

/** What a friend sees: the host's first name, the restaurant, dishes safe for the host, the cart. */
export async function groupView(ctx: Ctx, code: string) {
  const { hostId, hostName } = await findHost(ctx, code);
  const cart = await buildCartView(ctx, ctx.db, hostId);
  if (!cart.restaurant) throw groupClosed();

  const eater = await loadEater(ctx.db, hostId);
  const [restaurant] = await ctx.db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, cart.restaurant.id));
  const menu = await ctx.db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, cart.restaurant.id))
    .orderBy(dishes.id);
  return {
    host_name: hostName,
    restaurant: presentRestaurant(ctx, restaurant!, eater),
    dishes: menu
      .filter((dish) => checkDish(dish, eater).ok)
      .map((dish) => presentDish(dish, restaurant!, eater)),
    cart: {
      items: cart.items.map((item) => ({
        dish_id: item.dish_id,
        name: item.name,
        quantity: item.quantity,
        line_total: item.line_total,
        added_by: item.added_by,
      })),
      total: cart.total,
    },
  };
}

export async function addGroupItem(ctx: Ctx, code: string, input: z.infer<typeof groupAddInput>) {
  const { hostId } = await findHost(ctx, code);
  const [cart] = await ctx.db.select().from(carts).where(eq(carts.userId, hostId));
  if (!cart?.restaurantId) throw groupClosed();
  // replace_cart is never allowed here: a friend cannot throw away the host's cart.
  await addToCart(
    ctx,
    hostId,
    { dish_id: input.dish_id, quantity: input.quantity, replace_cart: false },
    input.name,
  );
  return groupView(ctx, code);
}

async function findHost(ctx: Ctx, code: string) {
  const [row] = await ctx.db
    .select({ hostId: carts.userId, name: users.name })
    .from(carts)
    .innerJoin(users, eq(users.id, carts.userId))
    .where(eq(carts.shareCodeHash, hash(code)));
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "This group order link is not valid any more.");
  }
  return { hostId: row.hostId, hostName: row.name.split(" ")[0] ?? "Your friend" };
}

function groupClosed() {
  return new AppError(
    409,
    "GROUP_CLOSED",
    "The host's cart is empty, so this group order is closed.",
  );
}
