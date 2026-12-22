/**
 * Where the evals run.
 *   local: the API runs inside this process on the database in DATABASE_URL (named pipe, see
 *          http.ts). Intents with a "clock" get their own server with opening hours enforced
 *          and that time of day.
 *   prod:  EVAL_API_URL (the live API) and EVAL_DATABASE_URL (its database, for grading).
 */
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "@twiggy/api/app";
import { loadConfig } from "@twiggy/api/config";
import { connect, type Db } from "@twiggy/api/db";
import { httpFetch, routeHostToSocket } from "../http";

export type Target = {
  name: "local" | "prod";
  db: Db;
  fetch: typeof fetch;
  /** The API to use for one intent; null if this target cannot run it. */
  apiFor(clock?: string): Promise<{ apiUrl: string; clock?: () => Date } | null>;
  close(): Promise<void>;
};

export async function openTarget(name: "local" | "prod", env = process.env): Promise<Target> {
  if (name === "prod") {
    const apiUrl = required(env, "EVAL_API_URL").replace(/\/$/, "");
    const { db, close } = connect(required(env, "EVAL_DATABASE_URL"));
    return {
      name,
      db,
      fetch: globalThis.fetch,
      apiFor: async (clock) => (clock ? null : { apiUrl }),
      close,
    };
  }

  const databaseUrl = required(env, "DATABASE_URL");
  const { db, close } = connect(databaseUrl);
  const servers: ReturnType<ReturnType<typeof createApp>["listen"]>[] = [];

  async function start(settings: Record<string, string>, now?: () => Date) {
    const config = loadConfig({
      ...env,
      DATABASE_URL: databaseUrl,
      EVAL_TOKENS_PER_MINUTE: "10000",
      ...settings,
    });
    const socketPath =
      process.platform === "win32"
        ? `\\\\.\\pipe\\twiggy-eval-${randomUUID()}`
        : join(tmpdir(), `twiggy-eval-${randomUUID()}.sock`);
    const server = createApp(db, config, now).listen(socketPath);
    await new Promise((resolve) => server.once("listening", resolve));
    servers.push(server);
    const host = `eval-${randomUUID().slice(0, 8)}.twiggy.test`;
    routeHostToSocket(host, socketPath);
    return `http://${host}`;
  }

  const normal = await start({});
  return {
    name,
    db,
    fetch: httpFetch,
    async apiFor(clock) {
      if (!clock) return { apiUrl: normal };
      const clockNow = clockAt(clock);
      const apiUrl = await start({ ENFORCE_OPEN_HOURS: "true" }, clockNow);
      return { apiUrl, clock: clockNow };
    },
    async close() {
      for (const server of servers) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
      await close();
    },
  };
}

/** A clock that starts today at hh:mm Indian time and then runs normally. */
export function clockAt(hhmm: string, realNow = () => Date.now()): () => Date {
  const today = new Date(realNow()).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const start = Date.parse(`${today}T${hhmm}:00+05:30`);
  const startedAt = realNow();
  return () => new Date(start + (realNow() - startedAt));
}

function required(env: Record<string, string | undefined>, key: string) {
  const value = env[key];
  if (!value) throw new Error(`Set ${key} (see packages/evals/README.md).`);
  return value;
}
