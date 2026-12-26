/**
 * Order status comes from the clock, not from a stored timer: given when an order was placed, we
 * can always say where it is now. That survives restarts and needs no background job to be
 * correct. SIM_SPEED makes the clock run faster for demos and tests (10 = ten times faster).
 */

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Cancelling is allowed only before the kitchen starts cooking. */
export const CANCELLABLE: readonly OrderStatus[] = ["PLACED", "ACCEPTED"];

export interface ScheduledStep {
  status: OrderStatus;
  /** Simulated minutes after the order was placed. */
  afterMinutes: number;
}

/**
 * The plan for one order: accepted after 1 minute, cooking from minute 2, on the road once the
 * slowest dish is ready, delivered at the promised ETA (never before it leaves the kitchen).
 */
export function orderSchedule(prepMinutes: number, etaMinutes: number): ScheduledStep[] {
  const leavesKitchen = 2 + prepMinutes;
  return [
    { status: "PLACED", afterMinutes: 0 },
    { status: "ACCEPTED", afterMinutes: 1 },
    { status: "PREPARING", afterMinutes: 2 },
    { status: "OUT_FOR_DELIVERY", afterMinutes: leavesKitchen },
    { status: "DELIVERED", afterMinutes: Math.max(etaMinutes, leavesKitchen + 1) },
  ];
}

export interface TimelineStep {
  status: OrderStatus;
  at: Date;
  reached: boolean;
}

/** Real time at which each step happens (or happened), with SIM_SPEED applied. */
export function orderTimeline(
  placedAt: Date,
  schedule: ScheduledStep[],
  simSpeed: number,
  now: Date,
): TimelineStep[] {
  return schedule.map(({ status, afterMinutes }) => {
    const at = new Date(placedAt.getTime() + (afterMinutes * 60_000) / simSpeed);
    return { status, at, reached: at.getTime() <= now.getTime() };
  });
}

/** The latest step already reached. */
export function currentStatus(timeline: TimelineStep[]): OrderStatus {
  return timeline.filter((step) => step.reached).at(-1)?.status ?? "PLACED";
}
