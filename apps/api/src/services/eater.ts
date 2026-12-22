/** The parts of a profile that the ordering rules need, loaded fresh for every request. */
import { eq } from "drizzle-orm";
import { profiles } from "../db/schema";
import { AppError } from "../errors";
import type { Conn } from "./context";

export type Eater = typeof profiles.$inferSelect;

export async function loadEater(conn: Conn, userId: string): Promise<Eater> {
  const [profile] = await conn.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) throw new AppError(404, "NOT_FOUND", "Profile not found.");
  return profile;
}

/** What we tell an agent about the filters applied on the user's behalf. */
export function profileFilters(eater: Eater) {
  return { diet: eater.diet, allergens: eater.allergens, city: eater.city };
}
