/** Reads environment variables once, at startup, and fails loudly if one is wrong. */
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(4000),
  /** "production" makes the session cookie HTTPS-only. */
  NODE_ENV: z.string().default("development"),
  /** How many proxies sit in front of us (Railway/Render: 1). Needed to see real client IPs. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Per IP and minute. High, because graders create one user per task, often from one IP. */
  EVAL_TOKENS_PER_MINUTE: z.coerce.number().int().positive().default(120),
  /** Per IP and minute, for the public group-order link (view and add). */
  GROUP_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(60),
  /** Per IP and minute, for signup and login together. Slows down password guessing. */
  AUTH_ATTEMPTS_PER_MINUTE: z.coerce.number().int().positive().default(20),
  /**
   * On by default (the spec): ordering outside a restaurant's open_hours (Indian time) is refused,
   * as is ordering from one with is_open=false. Off: only the is_open field blocks orders.
   */
  ENFORCE_OPEN_HOURS: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  /** How much faster than real time orders move through their statuses. */
  SIM_SPEED: z.coerce.number().positive().default(1),
  /** Rupees added to every non-empty order. Always part of `total`, so caps include it. */
  DELIVERY_FEE: z.coerce.number().int().min(0).default(0),
  /** How long a confirmation id from preview_order stays valid. */
  PREVIEW_TTL_SECONDS: z.coerce.number().int().positive().default(300),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
