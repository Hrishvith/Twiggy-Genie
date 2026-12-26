/** A per-IP limit that answers in our usual error shape. */
import { rateLimit } from "express-rate-limit";
import { AppError } from "../errors";

export function limitPerMinute(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    handler: (_req, _res, next) =>
      next(new AppError(429, "RATE_LIMITED", "Too many requests. Wait a minute and try again.")),
  });
}
