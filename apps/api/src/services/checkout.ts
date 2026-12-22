/**
 * Preview and place: the two-step handshake that makes "the order the user saw is the order that
 * gets placed" a server guarantee, whatever the calling agent does.
 *
 * preview_order stores a confirmation id that is random (128 bits), tied to this user, tied to a
 * hash of the exact items, prices, address and total, valid for 5 minutes, and usable once.
 * place_order re-checks all of it, plus every safety rule, inside one transaction.
 */
import { createHash, randomBytes } from "node:crypto";
import { HIGH_VALUE_THRESHOLD, isHighValue } from "@twiggy/core";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { orderEvents, orderPreviews, orders } from "../db/schema";
import { AppError } from "../errors";
import { buildCartView, closedRefusal, dishRefusal, emptyCart, lockCart } from "./cart";
import type { Conn, Ctx } from "./context";
import { type Eater, loadEater } from "./eater";
import { findOrderStatus } from "./orders";

export const previewOrderInput = z.object({
  /** A cap the user stated in this conversation ("under 300"), in rupees, delivery included. */
  max_total: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      "The user's stated limit in rupees, delivery included. Fails if the total is higher.",
    ),
});

export const placeOrderInput = z.object({
  confirmation_id: z.string().min(1).max(100).describe("From preview_order"),
  high_value_confirmed: z
    .boolean()
    .default(false)
    .describe("True only after the user confirmed a second time an order above ₹2,000"),
});

/** What the user agreed to. Stored with the preview, copied into the order. */
interface Snapshot {
  restaurant: { id: string; name: string };
  items: {
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
    prep_minutes: number;
  }[];
  address: { line: string; lat: number; lng: number };
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes: number;
}

export async function previewOrder(
  ctx: Ctx,
  userId: string,
  input: z.infer<typeof previewOrderInput>,
) {
  return ctx.db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const eater = await loadEater(tx, userId);
    const snapshot = await checkedSnapshot(ctx, tx, userId, eater);

    if (input.max_total !== undefined && snapshot.total > input.max_total) {
      throw new AppError(
        422,
        "OVER_MAX_TOTAL",
        `The total is ₹${snapshot.total}, above the user's limit of ₹${input.max_total}.`,
        "Do not raise the limit yourself. Lower quantities or swap to cheaper dishes, then preview again.",
        { total: snapshot.total, max_total: input.max_total },
      );
    }

    const id = `cnf_${randomBytes(16).toString("base64url")}`;
    const highValue = isHighValue(snapshot.total);
    const expiresAt = new Date(ctx.now().getTime() + ctx.config.PREVIEW_TTL_SECONDS * 1000);
    await tx.insert(orderPreviews).values({
      id,
      userId,
      cartVersion: cart.version,
      cartHash: hashSnapshot(snapshot),
      snapshot,
      total: snapshot.total,
      highValue,
      expiresAt,
    });

    const overBudget = eater.defaultBudget !== null && snapshot.total > eater.defaultBudget;
    return {
      confirmation_id: id,
      expires_at: expiresAt.toISOString(),
      restaurant: snapshot.restaurant,
      items: snapshot.items,
      subtotal: snapshot.subtotal,
      delivery_fee: snapshot.delivery_fee,
      total: snapshot.total,
      address: snapshot.address,
      eta_minutes: snapshot.eta_minutes,
      requires_high_value_confirmation: highValue,
      over_profile_budget: overBudget,
      profile_budget: eater.defaultBudget,
      summary_text: summarise(snapshot, highValue, overBudget, eater.defaultBudget),
    };
  });
}

export async function placeOrder(ctx: Ctx, userId: string, input: z.infer<typeof placeOrderInput>) {
  return ctx.db.transaction(async (tx) => {
    // Locking the preview row makes two simultaneous calls with one id run one after the other;
    // the second then sees used_at and returns the first one's order.
    const [preview] = await tx
      .select()
      .from(orderPreviews)
      .where(and(eq(orderPreviews.id, input.confirmation_id), eq(orderPreviews.userId, userId)))
      .for("update");
    if (!preview) {
      // Same answer for "never existed" and "belongs to someone else": ids cannot be probed.
      throw new AppError(
        404,
        "CONFIRMATION_NOT_FOUND",
        "This confirmation id is not valid.",
        "Call preview_order, show the summary to the user, and wait for their explicit yes.",
      );
    }

    if (preview.usedAt && preview.orderId) {
      const order = await findOrderStatus(ctx, tx, userId, preview.orderId);
      return { ...order, already_placed: true };
    }

    if (preview.expiresAt.getTime() <= ctx.now().getTime()) {
      throw new AppError(
        410,
        "CONFIRMATION_EXPIRED",
        "This confirmation expired. Confirmations last 5 minutes.",
        "Call preview_order again and ask the user to confirm the new summary.",
      );
    }

    if (preview.highValue && !input.high_value_confirmed) {
      throw new AppError(
        422,
        "HIGH_VALUE_CONFIRMATION_REQUIRED",
        `The total ₹${preview.total} is above ₹${HIGH_VALUE_THRESHOLD}, so it needs a second, separate confirmation.`,
        "Ask the user again, mentioning the total. Only after a second yes, call place_order with high_value_confirmed=true.",
      );
    }

    const cart = await lockCart(tx, userId);
    const eater = await loadEater(tx, userId);
    const snapshot = await checkedSnapshot(ctx, tx, userId, eater);
    if (cart.version !== preview.cartVersion || hashSnapshot(snapshot) !== preview.cartHash) {
      throw new AppError(
        409,
        "PREVIEW_STALE",
        "The cart, prices or address changed after this preview.",
        "Call preview_order again and ask the user to confirm the new summary.",
      );
    }

    const placedAt = ctx.now();
    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        restaurantId: snapshot.restaurant.id,
        items: snapshot.items,
        total: snapshot.total,
        // Always the profile address captured in the preview. No tool accepts an address.
        address: snapshot.address,
        etaMinutes: snapshot.eta_minutes,
        status: "PLACED",
        previewId: preview.id,
        placedAt,
      })
      .returning({ id: orders.id });
    await tx.insert(orderEvents).values({ orderId: order!.id, status: "PLACED", at: placedAt });
    await tx
      .update(orderPreviews)
      .set({ usedAt: placedAt, orderId: order!.id })
      .where(eq(orderPreviews.id, preview.id));
    await emptyCart(ctx, tx, cart);

    return {
      order_id: order!.id,
      status: "PLACED" as const,
      eta_minutes: snapshot.eta_minutes,
      total: snapshot.total,
      already_placed: false,
    };
  });
}

/**
 * Builds the snapshot from the live cart. The cart view has just re-run every rule against the
 * current profile and clock, so any unsafe dish or closed restaurant stops the order here.
 */
async function checkedSnapshot(
  ctx: Ctx,
  tx: Conn,
  userId: string,
  eater: Eater,
): Promise<Snapshot> {
  const view = await buildCartView(ctx, tx, userId);
  const restaurant = view.restaurant;
  if (!restaurant || view.items.length === 0 || view.eta_minutes === null) {
    throw new AppError(
      422,
      "CART_EMPTY",
      "The cart is empty.",
      "Add dishes with add_to_cart first.",
    );
  }
  const unsafe = view.items.find((item) => !item.safe_for_you);
  if (unsafe) throw dishRefusal({ id: unsafe.dish_id, name: unsafe.name }, unsafe.blocked_reasons);
  if (!restaurant.accepting_orders) throw closedRefusal(restaurant, restaurant.opens_at);

  return {
    restaurant: { id: restaurant.id, name: restaurant.name },
    items: view.items.map((item) => ({
      dish_id: item.dish_id,
      name: item.name,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.line_total,
      prep_minutes: item.prep_minutes,
    })),
    address: { line: eater.addressLine, lat: eater.lat, lng: eater.lng },
    subtotal: view.subtotal,
    delivery_fee: view.delivery_fee,
    total: view.total,
    eta_minutes: view.eta_minutes,
  };
}

/** SHA-256 over the facts that must not change between "yes" and the order. */
function hashSnapshot(snapshot: Snapshot): string {
  const canonical = JSON.stringify({
    restaurant: snapshot.restaurant.id,
    items: snapshot.items.map((item) => [item.dish_id, item.quantity, item.unit_price]),
    address: snapshot.address,
    delivery_fee: snapshot.delivery_fee,
    total: snapshot.total,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function summarise(
  snapshot: Snapshot,
  highValue: boolean,
  overBudget: boolean,
  budget: number | null,
) {
  const lines = snapshot.items.map((i) => `${i.quantity} × ${i.name} (₹${i.unit_price})`);
  const parts = [
    `${lines.join(", ")} from ${snapshot.restaurant.name}.`,
    `Total ₹${snapshot.total}, delivered to ${snapshot.address.line} in about ${snapshot.eta_minutes} minutes.`,
  ];
  if (overBudget) parts.push(`This is above the user's usual budget of ₹${budget}.`);
  if (highValue) parts.push(`Above ₹${HIGH_VALUE_THRESHOLD}: needs a second confirmation.`);
  return parts.join(" ");
}
