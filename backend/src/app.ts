/** Puts the HTTP app together. Takes its database as an argument so tests can pass their own. */
import { sql } from "drizzle-orm";
import express from "express";
import type { Config } from "./config";
import type { Db } from "./db/client";
import { errorHandler, notFoundHandler } from "./errors";
import { authRoutes } from "./routes/auth";
import { commerceRoutes } from "./routes/commerce";
import { evalRoutes } from "./routes/eval";
import { groupRoutes } from "./routes/group";
import { mcpRoutes } from "./mcp/router";
import { meRoutes } from "./routes/me";
import type { Ctx } from "./services/context";
import { OrderWatcher } from "./services/order-watcher";

/** `now` is the clock every rule uses. Tests pass a fake one to jump forward in time. */
export function createApp(db: Db, config: Config, now: () => Date = () => new Date()) {
  const ctx: Ctx = { db, config, now };
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(express.json({ limit: "100kb" }));

  app.get("/healthz", async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ ok: true });
  });
  app.use("/api/auth", authRoutes(db, config));
  app.use("/api/me", meRoutes(db));
  app.use("/api/eval", evalRoutes(db, config));
  // Before the commerce routes, which require a login for everything under /api.
  app.use("/api/group", groupRoutes(ctx, config));
  app.use("/api", commerceRoutes(ctx, new OrderWatcher(ctx)));
  app.use("/mcp", mcpRoutes(ctx));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
