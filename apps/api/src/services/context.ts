/**
 * What every service function receives: the database, the settings, and the clock. The clock is
 * passed in, not read from Date.now(), so tests can jump forward in time (expiry, order status).
 */
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import type { Config } from "../config";
import type { Db } from "../db/client";
import type * as schema from "../db/schema";

export interface Ctx {
  db: Db;
  config: Config;
  now: () => Date;
}

/** The database or an open transaction: both run queries the same way. */
export type Conn = PgDatabase<NodePgQueryResultHKT, typeof schema>;
