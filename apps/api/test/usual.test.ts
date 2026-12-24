/**
 * "Your usual" (GET /api/orders/usual, MCP get_usual_order): most-ordered restaurant and dish,
 * never offered when it is no longer safe for the profile or the restaurant is closed.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { profiles } from "../src/db/schema";
import { startApi, testClock } from "./helpers";

type Api = Awaited<ReturnType<typeof startApi>>;
let api: Api;
beforeAll(async () => void (api = await startApi()));
afterAll(() => api.stop());

async function order(token: string, dish_id: string, quantity: number) {
  await api.call("/api/cart/items", { token, body: { dish_id, quantity, replace_cart: true } });
  const shown = await api.call("/api/orders/preview", { token, body: {} });
  const placed = await api.call("/api/orders", {
    token,
    body: { confirmation_id: shown.json.confirmation_id },
  });
  expect(placed.status, JSON.stringify(placed.json)).toBe(201);
  api.clock.advanceMinutes(60); // the next order is placed later
}

async function userId(token: string): Promise<string> {
  return (await api.call("/api/me", { token })).json.id;
}

describe("your usual", () => {
  it("is empty without past orders", async () => {
    const token = await api.evalToken({ diet: "veg", allergens: [], city: "Bengaluru" });
    const { json } = await api.call("/api/orders/usual", { token });
    expect(json).toEqual({ usual: null, reason: "No past orders yet.", skipped: [] });
  });

  it("picks the most-ordered restaurant and dish, with the latest quantity", async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: [], city: "Bengaluru" });
    await order(token, "D0002", 1); // Chettinad Chicken, R001
    await order(token, "D0027", 1); // Medu Vada, R002
    await order(token, "D0002", 3);

    const { json } = await api.call("/api/orders/usual", { token });
    expect(json.usual).toMatchObject({
      restaurant: { id: "R001" },
      dish: { id: "D0002", safe_for_you: true },
      times_ordered: 2,
      usual_quantity: 3,
    });
  });

  it("skips a usual that is no longer safe, and one whose restaurant is closed", async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: [], city: "Bengaluru" });
    await order(token, "D0002", 1);
    await order(token, "D0002", 1);
    await order(token, "D0027", 2);

    // The user turned vegetarian: the chicken must not be offered.
    await api.db
      .update(profiles)
      .set({ diet: "veg" })
      .where(eq(profiles.userId, await userId(token)));
    const veg = (await api.call("/api/orders/usual", { token })).json;
    expect(veg.usual).toMatchObject({ dish: { id: "D0027" }, usual_quantity: 2 });
    expect(veg.skipped.join(" ")).toMatch(/D0002/);

    // At 04:00 with opening hours enforced, R002 (10:00-23:00) is closed: nothing to offer.
    const night = await startApi(
      { ENFORCE_OPEN_HOURS: "true" },
      testClock(new Date("2026-12-23T04:00:00+05:30")),
    );
    try {
      const closed = (await night.call("/api/orders/usual", { token })).json;
      expect(closed.usual).toBeNull();
      expect(closed.skipped.join(" ")).toMatch(/not taking orders/);
    } finally {
      await night.stop();
    }
  });
});
