/**
 * Runs before every deploy starts serving: apply migrations, then load the dataset. Both are
 * safe to repeat, so a restart or a second instance changes nothing.
 */
import { loadConfig } from "../src/config";
import { connect, runMigrations } from "../src/db/client";
import { seed } from "../src/db/seed";

const { db, close } = connect(loadConfig(process.env).DATABASE_URL);
try {
  await runMigrations(db);
  const result = await seed(db);
  console.log(`Release ready: ${result.restaurants} restaurants, ${result.dishes} dishes.`);
} finally {
  await close();
}
