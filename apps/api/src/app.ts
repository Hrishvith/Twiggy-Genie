/** Puts the HTTP app together. Takes its database as an argument so tests can pass their own. */
import { sql } from "drizzle-orm";
import express from "express";
import type { Config } from "./config";
import type { Db } from "./db/client";
import { errorHandler, notFoundHandler } from "./errors";
import { authRoutes } from "./routes/auth";
import { evalRoutes } from "./routes/eval";
import { meRoutes } from "./routes/me";

export function createApp(db: Db, config: Config) {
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

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
