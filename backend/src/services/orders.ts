/**
 * Tracking and cancelling. An order's status is worked out from the clock (core/lifecycle.ts).
 * Whenever we look at an order we "observe" it: store the statuses it has reached in
 * order_events and orders.status, so the database shows the history too.
 *
 * Every query filters by user_id. Someone else's order id gives 404, exactly like an id that does
 * not exist, so ids cannot be probed.
 */
import {
  CANCELLABLE,
  currentStatus,
  type OrderStatus,
  orderSchedule,
  orderTimeline,
} from "@twiggy/core";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { orderEvents, orders } from "../db/schema";
import { AppError } from "../errors";
import type { Conn, Ctx } from "./context";

export const trackOrderInput = z.object({
  order_id: z.string().max(100).optional().describe("Leave out for the latest order"),
});
export const cancelOrderInput = z.object({
  order_id: z.string().max(100),
  reason: z.string().max(300).optional(),
});

type OrderRow = typeof orders.$inferSelect;
interface OrderItem {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  prep_minutes: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function trackOrder(ctx: Ctx, userId: string, orderId?: string) {
  const order = orderId ? await findOrder(ctx.db, userId, orderId) : await latestOrder(ctx, userId);
  return presentTracking(ctx, await observe(ctx, ctx.db, order));
}

export async function cancelOrder(
  ctx: Ctx,
  userId: string,
  input: z.infer<typeof cancelOrderInput>,
) {
  return ctx.db.transaction(async (tx) => {
    const order = await observe(ctx, tx, await findOrder(tx, userId, input.order_id, true));
    if (order.status === "CANCELLED") {
      return { order_id: order.id, status: order.status, already_cancelled: true };
    }
    if (!CANCELLABLE.includes(order.status)) {
      throw new AppError(
        409,
        "CANCEL_NOT_ALLOWED",
        `The order is ${order.status} and can no longer be cancelled. Cancelling works only while it is PLACED or ACCEPTED.`,
        "Tell the user the kitchen has already started; offer to track the order instead.",
        { status: order.status },
      );
    }
    const now = ctx.now();
    await tx
      .update(orders)
      .set({ status: "CANCELLED", cancelledAt: now, cancelReason: input.reason ?? null })
      .where(eq(orders.id, order.id));
    await tx
      .insert(orderEvents)
      .values({ orderId: order.id, status: "CANCELLED", at: now })
      .onConflictDoNothing();
    return { order_id: order.id, status: "CANCELLED" as const, already_cancelled: false };
  });
}

/** Short status, used when place_order is retried with an id that was already used. */
export async function findOrderStatus(ctx: Ctx, conn: Conn, userId: string, orderId: string) {
  const order = await observe(ctx, conn, await findOrder(conn, userId, orderId));
  return {
    order_id: order.id,
    status: order.status,
    eta_minutes: order.etaMinutes,
    total: order.total,
  };
}

/** The user's recent orders, newest first. */
export async function listOrders(ctx: Ctx, userId: string) {
  const rows = await ctx.db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(20);
  const observed = await Promise.all(rows.map((row) => observe(ctx, ctx.db, row)));
  return { orders: observed.map((order) => presentTracking(ctx, order)) };
}

/** Brings the stored status up to date with the clock. Cancelled orders stay cancelled. */
export async function observe(ctx: Ctx, conn: Conn, order: OrderRow): Promise<OrderRow> {
  if (order.status === "CANCELLED") return order;
  const timeline = timelineOf(ctx, order);
  const reached = timeline.filter((step) => step.reached);
  const status = currentStatus(timeline);
  if (status === order.status) return order;

  await conn
    .insert(orderEvents)
    .values(reached.map((step) => ({ orderId: order.id, status: step.status, at: step.at })))
    .onConflictDoNothing();
  // "and status = old status": a cancel that slipped in between is never overwritten.
  await conn
    .update(orders)
    .set({ status })
    .where(and(eq(orders.id, order.id), eq(orders.status, order.status)));
  return { ...order, status };
}

export function presentTracking(ctx: Ctx, order: OrderRow) {
  const now = ctx.now();
  const timeline = timelineOf(ctx, order);
  const delivered = timeline.at(-1)!.at;
  const items = order.items as OrderItem[];
  const steps =
    order.status === "CANCELLED"
      ? [
          ...timeline.filter((step) => step.at <= (order.cancelledAt ?? now)),
          { status: "CANCELLED" as OrderStatus, at: order.cancelledAt ?? now, reached: true },
        ]
      : timeline;

  return {
    order_id: order.id,
    status: order.status,
    restaurant_id: order.restaurantId,
    items: items.map(({ dish_id, name, quantity, unit_price }) => ({
      dish_id,
      name,
      quantity,
      unit_price,
    })),
    total: order.total,
    address: order.address as { line: string; lat: number; lng: number },
    placed_at: order.placedAt.toISOString(),
    timeline: steps.map((step) => ({
      status: step.status,
      at: step.at.toISOString(),
      reached: step.reached,
    })),
    eta_remaining_minutes:
      order.status === "CANCELLED" || order.status === "DELIVERED"
        ? 0
        : Math.max(0, Math.ceil((delivered.getTime() - now.getTime()) / 60_000)),
  };
}

export function isFinished(status: OrderStatus) {
  return status === "DELIVERED" || status === "CANCELLED";
}

function timelineOf(ctx: Ctx, order: OrderRow) {
  const prep = Math.max(0, ...(order.items as OrderItem[]).map((item) => item.prep_minutes));
  const schedule = orderSchedule(prep, order.etaMinutes);
  return orderTimeline(order.placedAt, schedule, ctx.config.SIM_SPEED, ctx.now());
}

async function findOrder(conn: Conn, userId: string, orderId: string, lock = false) {
  if (!UUID.test(orderId)) throw orderNotFound();
  const query = conn
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
  const [order] = lock ? await query.for("update") : await query;
  if (!order) throw orderNotFound();
  return order;
}

async function latestOrder(ctx: Ctx, userId: string) {
  const [order] = await ctx.db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(1);
  if (!order) {
    throw new AppError(404, "NOT_FOUND", "This user has no orders yet.", "Place an order first.");
  }
  return order;
}

function orderNotFound() {
  return new AppError(
    404,
    "NOT_FOUND",
    "No order with this id for this user.",
    "Call track_order without an order_id to get the user's latest order.",
  );
}
