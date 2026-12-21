/** Creating users and reading or changing their profile. */
import { randomUUID } from "node:crypto";
import { type Allergen, CITY_CENTRES, type City, type Diet } from "@twiggy/core";
import { eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "../auth/passwords";
import { issueToken } from "../auth/tokens";
import type { Db } from "../db/client";
import { profiles, users } from "../db/schema";
import { AppError } from "../errors";

export interface ProfileInput {
  diet: Diet;
  allergens: Allergen[];
  city: City;
  defaultBudget: number | null;
  /** Left out: we deliver to the city centre until the user sets an address. */
  address?: { line: string; lat?: number; lng?: number };
}

export async function createUser(
  db: Db,
  input: { email: string; password: string; name: string; profile: ProfileInput },
) {
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email: input.email, name: input.name, passwordHash })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    if (!user) throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists.");
    await tx.insert(profiles).values({ userId: user.id, ...profileColumns(input.profile) });
    return issueToken(tx, user.id, "session");
  });
}

/** A throwaway user for automated tests. No password, so nobody can log in as them. */
export async function createEvalUser(db: Db, profile: ProfileInput) {
  const id = randomUUID();
  return db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({ id, email: `eval-${id}@eval.invalid`, name: "Eval user", isEval: true });
    await tx.insert(profiles).values({ userId: id, ...profileColumns(profile) });
    return issueToken(tx, id, "eval");
  });
}

export async function login(db: Db, email: string, password: string) {
  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  const ok = await verifyPassword(password, user?.passwordHash ?? null);
  if (!user || !ok) throw new AppError(401, "BAD_CREDENTIALS", "Wrong email or password.");
  return issueToken(db, user.id, "session");
}

export async function getMe(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId));
  if (!row) throw new AppError(404, "NOT_FOUND", "User not found.");
  // Built field by field, so the password hash can never slip into a response.
  return {
    id: row.users.id,
    email: row.users.email,
    name: row.users.name,
    is_eval: row.users.isEval,
    profile: {
      diet: row.profiles.diet,
      allergens: row.profiles.allergens,
      default_budget: row.profiles.defaultBudget,
      city: row.profiles.city,
      address_line: row.profiles.addressLine,
      lat: row.profiles.lat,
      lng: row.profiles.lng,
    },
  };
}

export async function updateProfile(db: Db, userId: string, input: ProfileInput) {
  await db.update(profiles).set(profileColumns(input)).where(eq(profiles.userId, userId));
}

function profileColumns({ diet, allergens, city, defaultBudget, address }: ProfileInput) {
  const centre = CITY_CENTRES[city];
  return {
    diet,
    allergens,
    city,
    defaultBudget,
    addressLine: address?.line ?? `City centre, ${city}`,
    lat: address?.lat ?? centre.lat,
    lng: address?.lng ?? centre.lng,
  };
}
