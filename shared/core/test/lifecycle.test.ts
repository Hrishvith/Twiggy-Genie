import { describe, expect, it } from "vitest";
import { availability, currentStatus, orderSchedule, orderTimeline } from "../src";

const placed = new Date("2026-12-22T12:00:00Z");
const minutesLater = (minutes: number) => new Date(placed.getTime() + minutes * 60_000);

describe("order lifecycle", () => {
  const schedule = orderSchedule(18, 40);

  it.each([
    [0, "PLACED"],
    [1, "ACCEPTED"],
    [2, "PREPARING"],
    [19, "PREPARING"],
    [20, "OUT_FOR_DELIVERY"],
    [40, "DELIVERED"],
    [500, "DELIVERED"],
  ])("after %i minutes: %s", (minutes, status) => {
    expect(currentStatus(orderTimeline(placed, schedule, 1, minutesLater(minutes)))).toBe(status);
  });

  it("runs faster with SIM_SPEED", () => {
    expect(currentStatus(orderTimeline(placed, schedule, 60, minutesLater(1)))).toBe("DELIVERED");
  });

  it("never delivers before the food leaves the kitchen", () => {
    const steps = orderSchedule(30, 10).map((step) => step.afterMinutes);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(steps.length);
  });
});

describe("availability", () => {
  const lateNight = { isOpen: true, openHours: "18:00-02:00" };
  const afternoon = new Date("2026-12-22T14:00:00+05:30");

  it("blocks outside hours only when enforcing", () => {
    expect(availability(lateNight, afternoon, true)).toEqual({
      is_open: true,
      open_now: false,
      accepting_orders: false,
      opens_at: new Date("2026-12-22T18:00:00+05:30").toISOString(),
    });
    expect(availability(lateNight, afternoon, false)).toMatchObject({
      open_now: false,
      accepting_orders: true,
      opens_at: null,
    });
  });

  it("always blocks a restaurant switched off in the database", () => {
    const closed = { isOpen: false, openHours: "10:00-23:00" };
    for (const enforce of [true, false]) {
      expect(availability(closed, afternoon, enforce)).toEqual({
        is_open: false,
        open_now: false,
        accepting_orders: false,
        opens_at: null,
      });
    }
  });
});
