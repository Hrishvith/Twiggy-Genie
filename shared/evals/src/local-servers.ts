/**
 * Three copies of the API on the test database, for running the contract tests locally:
 * normal settings; an order clock 600 times faster (a whole delivery takes seconds); and
 * confirmations that expire after 1 second (expiry without waiting 5 minutes).
 *
 * Each listens on a named pipe or Unix socket, not a TCP port (see http.ts for why).
 *
 * These servers use the real clock, so opening hours are not enforced here: otherwise the
 * tests on R001 (10:00-23:00) would fail when run at night. The hours rules have their own
 * tests with a fixed clock in backend/test/commerce.test.ts.
 */
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "@twiggy/api/app";
import { loadConfig } from "@twiggy/api/config";
import { connect } from "@twiggy/api/db";
import { routeHostToSocket } from "./http";

export async function startLocalServers() {
  const url = process.env.TEST_DATABASE_URL!;
  const { db, close } = connect(url);

  const start = async (name: string, env: Record<string, string>) => {
    const config = loadConfig({
      DATABASE_URL: url,
      EVAL_TOKENS_PER_MINUTE: "10000",
      ENFORCE_OPEN_HOURS: "false",
      ...env,
    });
    const socketPath =
      process.platform === "win32"
        ? `\\\\.\\pipe\\twiggy-${randomUUID()}`
        : join(tmpdir(), `twiggy-${randomUUID()}.sock`);
    const server = createApp(db, config).listen(socketPath);
    await new Promise((resolve) => server.once("listening", resolve));
    routeHostToSocket(`${name}.twiggy.test`, socketPath);
    return { server, url: `http://${name}.twiggy.test` };
  };
  const servers = {
    normal: await start("normal", {}),
    fastClock: await start("fast-clock", { SIM_SPEED: "600" }),
    shortTtl: await start("short-ttl", { PREVIEW_TTL_SECONDS: "1" }),
  };

  async function stop() {
    for (const { server } of Object.values(servers)) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await close();
  }

  return {
    base: servers.normal.url,
    fastClock: servers.fastClock.url,
    shortTtl: servers.shortTtl.url,
    stop,
  };
}
