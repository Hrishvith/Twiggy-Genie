/**
 * Loads restaurants and dishes from data/*.json. Safe to run again: rows are matched by id and
 * updated in place. Descriptions are sanitized here, once, so no reader can forget to do it.
 */
import { readFile } from "node:fs/promises";
import { dishRow, restaurantRow, sanitizeUntrustedText } from "@twiggy/core";
import { getTableColumns, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "./client";
import { dishes, restaurants } from "./schema";

/** Postgres allows 65,535 parameters per query; 500 rows of 10 columns stays far below it. */
const BATCH_SIZE = 500;

export async function seed(db: Db) {
  const restaurantRows = z.array(restaurantRow).parse(await readData("restaurants.json"));
  const dishRows = z.array(dishRow).parse(await readData("dishes.json"));

  const restaurantValues = restaurantRows.map((row) => {
    const { clean, flags } = sanitizeUntrustedText(row.description);
    return {
      id: row.id,
      name: row.name,
      city: row.city,
      cuisine: row.cuisine,
      descriptionRaw: row.description,
      descriptionClean: clean,
      flags,
      lat: row.lat,
      lng: row.lng,
      rating: row.rating,
      openHours: row.open_hours,
      isOpen: row.is_open,
      priceBand: row.price_band,
    };
  });
  const dishValues = dishRows.map((row) => ({
    id: row.id,
    restaurantId: row.restaurant_id,
    name: row.name,
    vegType: row.veg_type,
    jainFriendly: row.jain_friendly,
    spiceLevel: row.spice_level,
    allergens: row.allergens,
    price: row.price,
    prepMinutes: row.prep_minutes,
    rating: row.rating,
  }));

  // One transaction: a failure half way leaves the old catalogue untouched.
  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(restaurantValues)
      .onConflictDoUpdate({ target: restaurants.id, set: allColumnsFromNewRow(restaurants) });
    for (let start = 0; start < dishValues.length; start += BATCH_SIZE) {
      await tx
        .insert(dishes)
        .values(dishValues.slice(start, start + BATCH_SIZE))
        .onConflictDoUpdate({ target: dishes.id, set: allColumnsFromNewRow(dishes) });
    }
  });

  return {
    restaurants: restaurantValues.length,
    dishes: dishValues.length,
    flagged: restaurantValues.filter((row) => row.flags.length > 0).map((row) => row.id),
  };
}

async function readData(fileName: string): Promise<unknown> {
  const url = new URL(`../../../../data/${fileName}`, import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

/** Builds "col = excluded.col" for every column; `excluded` is Postgres' name for the new row. */
function allColumnsFromNewRow(table: PgTable) {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => [
      key,
      sql`excluded.${sql.identifier(column.name)}`,
    ]),
  );
}
