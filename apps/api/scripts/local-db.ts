/** `pnpm db:local start` / `pnpm db:local stop`: the development database, kept in .pgdata/. */
import { fileURLToPath } from "node:url";
import { localDatabaseUrl, startPostgres, stopPostgres } from "./postgres";

const DATA_DIR = fileURLToPath(new URL("../../../.pgdata", import.meta.url));
const PORT = 54329;

const command = process.argv[2];
if (command === "start") {
  await startPostgres(DATA_DIR, PORT);
  console.log(`Postgres is running: DATABASE_URL=${localDatabaseUrl(PORT)}`);
} else if (command === "stop") {
  await stopPostgres(DATA_DIR);
  console.log("Postgres stopped.");
} else {
  console.error("Usage: pnpm db:local start|stop");
  process.exitCode = 1;
}
