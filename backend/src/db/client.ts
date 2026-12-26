/** Opens the database. Works the same for local Postgres, tests and Neon. */
import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

// For other packages (the evals) that query with our tables: one drizzle instance, so types match.
export { eq } from "drizzle-orm";

export function connect(databaseUrl: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  // Neon drops idle connections. Without this listener that would crash the process.
  pool.on("error", (error) => console.error("Idle database connection lost:", error.message));
  const db: Db = drizzle(pool, { schema });
  return { db, close: () => pool.end() };
}

export async function runMigrations(db: Db) {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
}
