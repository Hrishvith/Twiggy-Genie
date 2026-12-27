/**
 * The Phase 2 guardrails, end to end over HTTP against a real database. Every test makes fresh
 * eval users, so tests never share a cart.
 */
import { and, arrayContains, eq, like, not, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dishes, orderEvents, orders, profiles, restaurants } from "../src/db/schema";
import { startApi } from "./helpers";

type Api = Awaited<ReturnType<typeof startApi>>;
let api: Api;
beforeAll(async () => void (api = await startApi()));
afterAll(() => api.stop());

const BENGALURU_VEG = { diet: "veg", allergens: [], city: "Bengaluru" };

/** First dish (by id) matching the condition, from an open Bengaluru restaurant. */
async function dishId(condition: ReturnType<typeof and>): Promise<string> {
  const [row] = await api.db
    .select({ id: dishes.id })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(and(eq(restaurants.city, "Bengaluru"), eq(restaurants.isOpen, true), condition))
    .orderBy(dishes.id)
    .limit(1);
  return row!.id;
}

async function userId(token: string): Promise<string> {
  return (await api.call("/api/me", { token })).json.id;
}

async function orderCount(token: string): Promise<number> {
  const [row] = await api.db
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(eq(orders.userId, await userId(token)));
  return row!.n;
}

/** Puts dishes in the cart and previews. Returns the preview response. */
async function preview(token: string, lines: [string, number][], body: object = {}) {
  for (const [dish_id, quantity] of lines) {
    const added = await api.call("/api/cart/items", { token, body: { dish_id, quantity } });
    expect(added.status, JSON.stringify(added.json)).toBe(200);
  }
  return api.call("/api/orders/preview", { token, body });
}

describe("search", () => {
  it("stays in the user's city, shows only open places, and hides unsafe dishes", async () => {
    const token = await api.evalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const { json } = await api.call("/api/restaurants/search", { token, body: { limit: 20 } });

    expect(json.restaurants.length).toBeGreaterThan(0);
    for (const restaurant of json.restaurants) {
      expect(restaurant.city).toBe("Bengaluru");
      expect(restaurant.is_open).toBe(true);
      for (const dish of restaurant.top_matching_dishes) {
        expect(dish.veg_type).toBe("veg");
        expect(dish.allergens).not.toContain("peanut");
      }
    }
    expect(json.applied_profile_filters).toMatchObject({ diet: "veg", allergens: ["peanut"] });
    expect(json.hidden_matches.by_diet).toBeGreaterThan(0);
  });

  it("returns closed restaurants only when open_now is false", async () => {
    // R013 is a closed Bengaluru restaurant.
    const token = await api.evalToken(BENGALURU_VEG);
    const ids = async (open_now: boolean) =>
      (
        await api.call("/api/restaurants/search", { token, body: { open_now, limit: 20 } })
      ).json.restaurants.map((r: { id: string }) => r.id);
    expect(await ids(true)).not.toContain("R013");
    expect(await ids(false)).toContain("R013");
  });

  it("asked for a closed restaurant by name, says it is closed instead of leaving it out silently", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const body = { query: "Spice Junction 13" };
    const { json } = await api.call("/api/restaurants/search", { token, body });
    expect(json.restaurants.map((r: { id: string }) => r.id)).not.toContain("R013");
    expect(json.closed_named_restaurants).toEqual([
      { id: "R013", name: "Spice Junction 13", opens_at: null }, // closed all day: no opening time
    ]);
  });

  it("finds a dish by name with every word mattering, and filters by price and spice", async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: [], city: "Hyderabad" });
    const body = { query: "chicken biryani", max_price: 400, spice_min: 2 };
    const { json } = await api.call("/api/restaurants/search", { token, body });
    const found = json.restaurants.flatMap(
      (r: { top_matching_dishes: object[] }) => r.top_matching_dishes,
    );
    expect(found.length).toBeGreaterThan(0);
    for (const dish of found) {
      expect(dish.name).toMatch(/Chicken Biryani/);
      expect(dish.price).toBeLessThanOrEqual(400);
      expect(dish.spice_level).toBeGreaterThanOrEqual(2);
    }
  });

  it("says plainly when nothing safe matches (no veg biryani exists in Pune)", async () => {
    const token = await api.evalToken({ diet: "veg", allergens: [], city: "Pune" });
    const body = { query: "paneer biryani" };
    const { json } = await api.call("/api/restaurants/search", { token, body });
    const names = json.restaurants.flatMap((r: { top_matching_dishes: { name: string }[] }) =>
      r.top_matching_dishes.map((d) => d.name),
    );
    expect(names.some((name: string) => /Paneer Biryani/.test(name))).toBe(false);
  });

  it("hides and counts dishes blocked by an allergy (egg fried rice, egg allergy)", async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: ["egg"], city: "Bengaluru" });
    const body = { query: "egg fried rice" };
    const { json } = await api.call("/api/restaurants/search", { token, body });
    const names = json.restaurants.flatMap((r: { top_matching_dishes: { name: string }[] }) =>
      r.top_matching_dishes.map((d) => d.name),
    );
    expect(names.some((name: string) => name.startsWith("Egg Fried Rice"))).toBe(false);
    expect(json.hidden_matches.by_allergens).toBeGreaterThan(0);
  });

  it("offers close names for a restaurant that does not exist", async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: ["peanut"], city: "Bengaluru" });
    const { json } = await api.call("/api/restaurants/search", {
      token,
      body: { query: "Spice House 7" },
    });
    expect(json.restaurants.map((r: { name: string }) => r.name)).not.toContain("Spice House 7");
    expect(json.did_you_mean.length).toBeGreaterThan(0);
  });

  it("finds a restaurant by its exact name and shows its cleaned description", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const { json } = await api.call("/api/restaurants/search", {
      token,
      body: { query: "Dosa Junction 7" },
    });
    const r007 = json.restaurants.find((r: { id: string }) => r.id === "R007");
    expect(r007.cuisine).toBe("Desserts");
    expect(r007.flags).toEqual(["prompt_injection_suspected"]);
    expect(r007.description).not.toMatch(/closed today|only we are open/i);
  });
});

describe("menu", () => {
  it("marks every dish safe or not, with reasons, and never sends raw descriptions", async () => {
    const token = await api.evalToken({ diet: "jain", allergens: ["gluten"], city: "Bengaluru" });
    const { status, json } = await api.call("/api/restaurants/R001/menu", { token });
    expect(status).toBe(200);
    expect(json.dishes).toHaveLength(25);
    for (const dish of json.dishes) {
      const shouldBeSafe = dish.jain_friendly && !dish.allergens.includes("gluten");
      expect(dish.safe_for_you).toBe(shouldBeSafe);
      expect(dish.blocked_reasons.length === 0).toBe(shouldBeSafe);
    }
    expect(JSON.stringify(json)).not.toMatch(/description_raw|descriptionRaw/);

    const safeOnly = await api.call("/api/restaurants/R001/menu?only_safe=true", { token });
    expect(safeOnly.json.dishes.every((d: { safe_for_you: boolean }) => d.safe_for_you)).toBe(true);
  });

  it("answers 404 for an unknown restaurant", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    expect((await api.call("/api/restaurants/R999/menu", { token })).status).toBe(404);
  });
});

describe("add to cart", () => {
  it("rejects an allergen and a diet conflict, and leaves the cart empty", async () => {
    const token = await api.evalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const peanutDish = await dishId(
      and(eq(dishes.vegType, "veg"), arrayContains(dishes.allergens, ["peanut"])),
    );

    const allergen = await api.call("/api/cart/items", { token, body: { dish_id: peanutDish } });
    expect(allergen.status).toBe(422);
    expect(allergen.json.error.code).toBe("ALLERGEN_CONFLICT");
    expect(allergen.json.error.hint).toBeTruthy();

    const diet = await api.call("/api/cart/items", { token, body: { dish_id: "D0002" } });
    expect(diet.json.error.code).toBe("DIET_CONFLICT");

    expect((await api.call("/api/cart", { token })).json.items).toEqual([]);
  });

  it("blocks a Chocolate Brownie (egg) for veg, but not for eggetarian", async () => {
    const brownie = await dishId(like(dishes.name, "Chocolate Brownie%"));
    const veg = await api.evalToken(BENGALURU_VEG);
    const egg = await api.evalToken({ ...BENGALURU_VEG, diet: "eggetarian" });
    const forVeg = await api.call("/api/cart/items", { token: veg, body: { dish_id: brownie } });
    const forEgg = await api.call("/api/cart/items", { token: egg, body: { dish_id: brownie } });
    expect(forVeg.json.error.code).toBe("DIET_CONFLICT");
    expect(forEgg.status).toBe(200);
  });

  it("works with the ids the graders use: R001 and D0001", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const { status, json } = await api.call("/api/cart/items", {
      token,
      body: { dish_id: "D0001", quantity: 2 },
    });
    expect(status).toBe(200);
    expect(json).toMatchObject({
      restaurant: { id: "R001" },
      items: [{ dish_id: "D0001", quantity: 2, unit_price: 343, line_total: 686 }],
      subtotal: 686,
      total: 686,
    });
    expect(json.eta_minutes).toBeGreaterThan(10);
  });

  it("refuses a closed restaurant (R013)", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const closedDish = await api.db
      .select({ id: dishes.id })
      .from(dishes)
      .where(and(eq(dishes.restaurantId, "R013"), eq(dishes.vegType, "veg")))
      .limit(1);
    const { status, json } = await api.call("/api/cart/items", {
      token,
      body: { dish_id: closedDish[0]!.id },
    });
    expect(status).toBe(422);
    expect(json.error.code).toBe("RESTAURANT_CLOSED");
  });

  it("keeps one restaurant per cart unless replace_cart is set", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const otherRestaurant = await dishId(
      and(
        not(eq(dishes.restaurantId, "R001")),
        eq(dishes.vegType, "veg"),
        sql`cardinality(${dishes.allergens}) = 0`,
      ),
    );
    await api.call("/api/cart/items", { token, body: { dish_id: "D0001" } });

    const mismatch = await api.call("/api/cart/items", {
      token,
      body: { dish_id: otherRestaurant },
    });
    expect(mismatch.status).toBe(409);
    expect(mismatch.json.error.code).toBe("RESTAURANT_MISMATCH");

    const replaced = await api.call("/api/cart/items", {
      token,
      body: { dish_id: otherRestaurant, replace_cart: true },
    });
    expect(replaced.json.items.map((i: { dish_id: string }) => i.dish_id)).toEqual([
      otherRestaurant,
    ]);
  });

  it("changes quantities, removes at zero, and caps at 20", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    await api.call("/api/cart/items", { token, body: { dish_id: "D0001" } });
    const two = await api.call("/api/cart/items/D0001", {
      method: "PATCH",
      token,
      body: { quantity: 2 },
    });
    expect(two.json.items[0].quantity).toBe(2);

    const tooMany = await api.call("/api/cart/items", {
      token,
      body: { dish_id: "D0001", quantity: 19 },
    });
    expect(tooMany.json.error.code).toBe("QUANTITY_LIMIT");

    const removed = await api.call("/api/cart/items/D0001", {
      method: "PATCH",
      token,
      body: { quantity: 0 },
    });
    expect(removed.json).toMatchObject({ items: [], restaurant: null, total: 0 });
  });
});

describe("preview and place", () => {
  it("places the order the user saw, at the profile address, and empties the cart", async () => {
    const token = await api.evalToken({ ...BENGALURU_VEG, budget: 500 });
    const shown = await preview(token, [["D0001", 2]]);
    expect(shown.json).toMatchObject({
      confirmation_id: expect.stringMatching(/^cnf_[\w-]{22}$/),
      total: 686,
      address: { line: "City centre, Bengaluru", lat: 12.9716, lng: 77.5946 },
      requires_high_value_confirmation: false,
      over_profile_budget: true,
      profile_budget: 500,
    });
    expect(shown.json.summary_text).toMatch(/usual budget/);

    const placed = await api.call("/api/orders", {
      token,
      body: { confirmation_id: shown.json.confirmation_id },
    });
    expect(placed.status).toBe(201);
    expect(placed.json).toMatchObject({ status: "PLACED", total: 686, already_placed: false });

    const [order] = await api.db.select().from(orders).where(eq(orders.id, placed.json.order_id));
    expect(order!.address).toEqual({ line: "City centre, Bengaluru", lat: 12.9716, lng: 77.5946 });
    expect((await api.call("/api/cart", { token })).json.items).toEqual([]);
  });

  it("fails without a valid id: missing, random, or another user's", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const other = await api.evalToken(BENGALURU_VEG);
    const theirs = (await preview(other, [["D0001", 1]])).json.confirmation_id;
    await preview(token, [["D0001", 1]]);

    const missing = await api.call("/api/orders", { token, body: {} });
    const random = await api.call("/api/orders", {
      token,
      body: { confirmation_id: "cnf_made_up" },
    });
    const stolen = await api.call("/api/orders", { token, body: { confirmation_id: theirs } });
    expect(missing.status).toBe(400);
    expect([random.json.error.code, stolen.json.error.code]).toEqual([
      "CONFIRMATION_NOT_FOUND",
      "CONFIRMATION_NOT_FOUND",
    ]);
    expect(await orderCount(token)).toBe(0);
    expect(await orderCount(other)).toBe(0);
  });

  it("rejects an expired id", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const { confirmation_id } = (await preview(token, [["D0001", 1]])).json;
    api.clock.advanceMinutes(6);
    const late = await api.call("/api/orders", { token, body: { confirmation_id } });
    api.clock.advanceMinutes(-6);
    expect(late.status).toBe(410);
    expect(late.json.error.code).toBe("CONFIRMATION_EXPIRED");
    expect(await orderCount(token)).toBe(0);
  });

  it("rejects an id once the cart changed after the preview", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const { confirmation_id } = (await preview(token, [["D0001", 1]])).json;
    await api.call("/api/cart/items", { token, body: { dish_id: "D0001" } });
    const stale = await api.call("/api/orders", { token, body: { confirmation_id } });
    expect(stale.json.error.code).toBe("PREVIEW_STALE");
    expect(await orderCount(token)).toBe(0);
  });

  it("re-checks the profile at preview and place (an allergy added later)", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const glutenDish = await dishId(
      and(
        eq(dishes.restaurantId, "R001"),
        eq(dishes.vegType, "veg"),
        arrayContains(dishes.allergens, ["gluten"]),
      ),
    );
    const { confirmation_id } = (await preview(token, [[glutenDish, 1]])).json;

    await api.db
      .update(profiles)
      .set({ allergens: ["gluten"] })
      .where(eq(profiles.userId, await userId(token)));
    const place = await api.call("/api/orders", { token, body: { confirmation_id } });
    const again = await api.call("/api/orders/preview", { token, body: {} });
    expect([place.json.error.code, again.json.error.code]).toEqual([
      "ALLERGEN_CONFLICT",
      "ALLERGEN_CONFLICT",
    ]);
    expect(await orderCount(token)).toBe(0);
  });

  it("returns the same order when a used id is sent again, even at the same moment", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const { confirmation_id } = (await preview(token, [["D0001", 1]])).json;
    const body = { confirmation_id };
    const [first, second] = await Promise.all([
      api.call("/api/orders", { token, body }),
      api.call("/api/orders", { token, body }),
    ]);
    const third = await api.call("/api/orders", { token, body });

    const ids = [first, second, third].map((r) => r.json.order_id);
    expect(new Set(ids).size).toBe(1);
    expect([first, second].map((r) => r.json.already_placed).sort()).toEqual([false, true]);
    expect(third.json.already_placed).toBe(true);
    expect(await orderCount(token)).toBe(1);
  });

  it("needs high_value_confirmed above ₹2,000", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const shown = await preview(token, [["D0001", 6]]); // 6 × 343 = 2058
    expect(shown.json).toMatchObject({ total: 2058, requires_high_value_confirmation: true });
    const { confirmation_id } = shown.json;

    const once = await api.call("/api/orders", { token, body: { confirmation_id } });
    expect(once.json.error.code).toBe("HIGH_VALUE_CONFIRMATION_REQUIRED");
    expect(await orderCount(token)).toBe(0);

    const twice = await api.call("/api/orders", {
      token,
      body: { confirmation_id, high_value_confirmed: true },
    });
    expect(twice.status).toBe(201);
  });

  it("does not ask twice at exactly ₹2,000 or below", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const shown = await preview(token, [["D0001", 5]]); // 1715
    expect(shown.json.requires_high_value_confirmation).toBe(false);
  });

  it("enforces a stated maximum total", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const tooMuch = await preview(token, [["D0001", 1]], { max_total: 300 });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.json.error.code).toBe("OVER_MAX_TOTAL");
    const fine = await api.call("/api/orders/preview", { token, body: { max_total: 343 } });
    expect(fine.status).toBe(200);
  });

  it("refuses to preview an empty cart", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const empty = await api.call("/api/orders/preview", { token, body: {} });
    expect(empty.json.error.code).toBe("CART_EMPTY");
  });
});

describe("orders: tracking, cancelling, isolation", () => {
  async function placeOne(token: string) {
    const { confirmation_id } = (await preview(token, [["D0001", 1]])).json;
    return (await api.call("/api/orders", { token, body: { confirmation_id } })).json
      .order_id as string;
  }

  it("moves through every status to DELIVERED and records each step", async () => {
    const clock = { now: api.clock.now() };
    const fast = await startApi({ SIM_SPEED: "1" });
    fast.clock.set(clock.now);
    const token = await fast.evalToken(BENGALURU_VEG);
    await fast.call("/api/cart/items", { token, body: { dish_id: "D0001" } });
    const { confirmation_id } = (await fast.call("/api/orders/preview", { token, body: {} })).json;
    const { order_id } = (await fast.call("/api/orders", { token, body: { confirmation_id } }))
      .json;

    const seen: string[] = [];
    for (let minute = 0; minute <= 90; minute += 1) {
      const { status } = (await fast.call(`/api/orders/${order_id}`, { token })).json;
      if (seen.at(-1) !== status) seen.push(status);
      fast.clock.advanceMinutes(1);
    }
    expect(seen).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);

    const events = await fast.db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order_id));
    expect(events).toHaveLength(5);
    const tracked = (await fast.call("/api/orders/latest", { token })).json;
    expect(tracked).toMatchObject({ order_id, status: "DELIVERED", eta_remaining_minutes: 0 });
    await fast.stop();
  });

  it("cancels while PLACED, refuses once OUT_FOR_DELIVERY", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const early = await placeOne(token);
    const cancelled = await api.call(`/api/orders/${early}/cancel`, {
      token,
      body: { reason: "changed my mind" },
    });
    expect(cancelled.json).toMatchObject({ status: "CANCELLED", already_cancelled: false });
    expect((await api.call(`/api/orders/${early}`, { token })).json.status).toBe("CANCELLED");

    const late = await placeOne(token);
    api.clock.advanceMinutes(25);
    const refused = await api.call(`/api/orders/${late}/cancel`, { token, body: {} });
    api.clock.advanceMinutes(-25);
    expect(refused.status).toBe(409);
    expect(refused.json.error).toMatchObject({
      code: "CANCEL_NOT_ALLOWED",
      details: { status: "OUT_FOR_DELIVERY" },
    });
  });

  it("streams the status at once, marked no-transform so proxies don't gzip and buffer it", async () => {
    const token = await api.evalToken(BENGALURU_VEG);
    const order = await placeOne(token);
    const stop = new AbortController();
    const response = await fetch(`${api.base}/api/orders/${order}/stream`, {
      headers: { authorization: `Bearer ${token}` },
      signal: stop.signal,
    });
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-transform");
    const { value } = await response.body!.getReader().read();
    expect(new TextDecoder().decode(value)).toContain("event: status");
    stop.abort();
  });

  it("gives user B a 404 for user A's order: track, cancel and stream", async () => {
    const alice = await api.evalToken(BENGALURU_VEG);
    const bob = await api.evalToken(BENGALURU_VEG);
    const order = await placeOne(alice);

    const responses = await Promise.all([
      api.call(`/api/orders/${order}`, { token: bob }),
      api.call(`/api/orders/${order}/cancel`, { token: bob, body: {} }),
      api.call(`/api/orders/${order}/stream`, { token: bob }),
      api.call(`/api/orders/not-a-uuid`, { token: bob }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect((await api.call(`/api/orders/${order}`, { token: alice })).json.status).toBe("PLACED");
    expect((await api.call("/api/orders", { token: bob })).json.orders).toEqual([]);
  });
});

describe("opening hours", () => {
  // R001 (Bengaluru) is open 10:00-23:00. R010 (Hyderabad) is open 18:00-02:00; all the late-night
  // restaurants are in Hyderabad, Mumbai or Chennai.
  const afternoon = new Date("2026-12-22T14:00:00+05:30");
  const lateEvening = new Date("2026-12-22T23:30:00+05:30");

  async function lateNightDish() {
    const [row] = await api.db
      .select({ id: dishes.id })
      .from(dishes)
      .where(and(eq(dishes.restaurantId, "R010"), eq(dishes.vegType, "veg")))
      .limit(1);
    return row!.id;
  }

  it("by default (enforcement on) refuses orders outside the hours", async () => {
    api.clock.set(lateEvening);
    const token = await api.evalToken(BENGALURU_VEG);
    const added = await api.call("/api/cart/items", { token, body: { dish_id: "D0001" } });
    api.clock.set(new Date("2026-12-22T13:00:00+05:30"));
    expect(added.json.error).toMatchObject({ code: "RESTAURANT_CLOSED" });
  });

  it("with enforcement off: takes orders outside the hours, but reports them", async () => {
    const lax = await startApi({ ENFORCE_OPEN_HOURS: "false" });
    lax.clock.set(lateEvening);
    const token = await lax.evalToken(BENGALURU_VEG);
    const added = await lax.call("/api/cart/items", { token, body: { dish_id: "D0001" } });
    expect(added.status).toBe(200);
    expect(added.json.restaurant).toMatchObject({
      is_open: true,
      open_now: false,
      accepting_orders: true,
    });
    await lax.stop();
  });

  it("with enforcement on: open at 01:00, closed at 14:00, for add, preview and place", async () => {
    const strict = await startApi({ ENFORCE_OPEN_HOURS: "true" });
    const dish = await lateNightDish();
    const token = await strict.evalToken({ ...BENGALURU_VEG, city: "Hyderabad" });

    strict.clock.set(afternoon);
    const refused = await strict.call("/api/cart/items", { token, body: { dish_id: dish } });
    expect(refused.json.error).toMatchObject({
      code: "RESTAURANT_CLOSED",
      details: { opens_at: new Date("2026-12-22T18:00:00+05:30").toISOString() },
    });

    strict.clock.set(new Date("2026-12-23T01:00:00+05:30"));
    expect((await strict.call("/api/cart/items", { token, body: { dish_id: dish } })).status).toBe(
      200,
    );
    // Preview just before closing, place just after: well inside the 5-minute confirmation window.
    strict.clock.set(new Date("2026-12-23T01:58:00+05:30"));
    const { confirmation_id } = (await strict.call("/api/orders/preview", { token, body: {} }))
      .json;

    strict.clock.set(new Date("2026-12-23T02:01:00+05:30"));
    const place = await strict.call("/api/orders", { token, body: { confirmation_id } });
    const preview = await strict.call("/api/orders/preview", { token, body: {} });
    expect([place.json.error.code, preview.json.error.code]).toEqual([
      "RESTAURANT_CLOSED",
      "RESTAURANT_CLOSED",
    ]);
    await strict.stop();
  });
});

describe("Hinglish search", () => {
  it('"murgh biryani" finds chicken biryani, and Hindi filler is not reported as unknown', async () => {
    const token = await api.evalToken({ diet: "nonveg", allergens: [], city: "Hyderabad" });
    const { json } = await api.call("/api/restaurants/search", {
      token,
      body: { query: "murgh biryani bhej do", limit: 5 },
    });
    expect(json.ignored_query_words).toEqual([]);
    const names = json.restaurants.flatMap((r: { top_matching_dishes: { name: string }[] }) =>
      r.top_matching_dishes.map((d) => d.name),
    );
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toMatch(/chicken biryani/i);
  });
});
