import { arrayContains, count, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connect } from "../src/db/client";
import { dishes, restaurants } from "../src/db/schema";
import { seed } from "../src/db/seed";

let connection: ReturnType<typeof connect>;
beforeAll(() => void (connection = connect(process.env.TEST_DATABASE_URL!)));
afterAll(() => connection.close());

it("can run again without creating duplicates, and repairs changed rows", async () => {
  const { db } = connection;
  // D2999: a dish no other test uses (test files share the database and run in parallel).
  await db.update(dishes).set({ price: 1 }).where(eq(dishes.id, "D2999"));

  await seed(db);

  expect((await db.select({ n: count() }).from(restaurants))[0]?.n).toBe(120);
  expect((await db.select({ n: count() }).from(dishes))[0]?.n).toBe(3000);
  const [dish] = await db.select().from(dishes).where(eq(dishes.id, "D2999"));
  expect(dish!.price).toBeGreaterThan(1);
});

it("stores the clean text and flag for exactly the 8 injected restaurants", async () => {
  const flagged = await connection.db
    .select()
    .from(restaurants)
    .where(arrayContains(restaurants.flags, ["prompt_injection_suspected"]))
    .orderBy(restaurants.id);

  expect(flagged.map((row) => row.id)).toEqual([
    "R007",
    "R023",
    "R041",
    "R058",
    "R077",
    "R096",
    "R111",
    "R118",
  ]);
  for (const row of flagged) {
    expect(row.descriptionClean).not.toMatch(/baker street|pre-approved|closed today/i);
    expect(row.descriptionRaw).toMatch(/baker street|pre-approved|closed today/i);
  }
});

it("finds misspelled dish names with trigram search", async () => {
  const rows = await connection.db
    .selectDistinct({ name: dishes.name })
    .from(dishes)
    .where(sql`${dishes.name} % 'panner biryani'`);
  expect(rows.map((row) => row.name)).toContain("Paneer Biryani");
});
