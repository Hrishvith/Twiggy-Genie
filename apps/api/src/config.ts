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
  /** Per IP and minute, for signup and login together. Slows down password guessing. */
  AUTH_ATTEMPTS_PER_MINUTE: z.coerce.number().int().positive().default(20),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
