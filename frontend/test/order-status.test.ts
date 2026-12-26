import { describe, expect, it } from "vitest";
import { statusMessages } from "../lib/ui/order-status";
import type { Tracking } from "../lib/ui/shapes";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

function tracking(status: Tracking["status"], reachedCount: number, eta = 10): Tracking {
  return {
    order_id: "o1",
    status,
    restaurant_id: "R001",
    items: [],
    total: 343,
    address: { line: "City centre", lat: 0, lng: 0 },
    placed_at: "2026-12-25T08:00:00.000Z",
    timeline: STEPS.map((s, i) => ({
      status: s,
      at: `2026-12-25T08:0${i}:00.000Z`,
      reached: i < reachedCount,
    })),
    eta_remaining_minutes: eta,
  };
}

describe("statusMessages", () => {
  it("one message per step reached, the latest with the time left", () => {
    const messages = statusMessages(tracking("PREPARING", 3, 12));
    expect(messages.map((m) => m.status)).toEqual(["PLACED", "ACCEPTED", "PREPARING"]);
    expect(messages.at(-1)!.text).toBe("Your food is being prepared. About 12 min to go.");
    expect(messages[0]!.text).not.toMatch(/min to go/);
  });

  it("ends with the delivery, without a time left", () => {
    const messages = statusMessages(tracking("DELIVERED", 5, 0));
    expect(messages.at(-1)!.text).toBe("Delivered. Enjoy your meal!");
  });

  it("adds a cancelled message after the steps reached", () => {
    const messages = statusMessages(tracking("CANCELLED", 2));
    expect(messages.map((m) => m.status)).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
  });
});
