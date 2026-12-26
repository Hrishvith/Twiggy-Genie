/** `pnpm db:migrate`: brings the database in DATABASE_URL up to the latest schema. */
import { loadConfig } from "../src/config";
import { connect, runMigrations } from "../src/db/client";

const { db, close } = connect(loadConfig(process.env).DATABASE_URL);
await runMigrations(db).finally(close);
console.log("Migrations applied.");
