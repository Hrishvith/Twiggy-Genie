/**
 * Gives the tests a real, seeded Postgres. CI passes TEST_DATABASE_URL; on a laptop we start a
 * throwaway server in the temp folder and delete it afterwards.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localDatabaseUrl, startPostgres, stopPostgres } from "../scripts/postgres";
import { connect, runMigrations } from "../src/db/client";
import { seed } from "../src/db/seed";

export default async function setup() {
  let cleanUp = async () => {};

  if (!process.env.TEST_DATABASE_URL) {
    const folder = await mkdtemp(join(tmpdir(), "twiggy-test-"));
    const dataDir = join(folder, "db");
    const port = await freePort();
    await startPostgres(dataDir, port);
    process.env.TEST_DATABASE_URL = localDatabaseUrl(port);
    cleanUp = async () => {
      await stopPostgres(dataDir);
      await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    };
  }

  const { db, close } = connect(process.env.TEST_DATABASE_URL);
  await runMigrations(db);
  await seed(db);
  await close();
  return cleanUp;
}

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}
