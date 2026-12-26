/** `pnpm db:seed`: loads the dataset into the database in DATABASE_URL. */
import { loadConfig } from "../src/config";
import { connect } from "../src/db/client";
import { seed } from "../src/db/seed";

const { db, close } = connect(loadConfig(process.env).DATABASE_URL);
const result = await seed(db).finally(close);
console.log(`Seeded ${result.restaurants} restaurants and ${result.dishes} dishes.`);
console.log(`Injection found and removed in: ${result.flagged.join(", ")}`);
