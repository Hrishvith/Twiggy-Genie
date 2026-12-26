/** Sign up, log in, log out. The browser gets the token in a cookie that scripts cannot read. */
import { type CookieOptions, Router } from "express";
import { z } from "zod";
import { getAuth, requireAuth, SESSION_COOKIE } from "../auth/middleware";
import { MAX_PASSWORD_BYTES } from "../auth/passwords";
import { revokeToken, SESSION_DAYS } from "../auth/tokens";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { createUser, login } from "../services/users";
import { limitPerMinute } from "./rate-limit";
import { allergensField, cityField, dietField } from "./schemas";

const emailField = z.string().trim().toLowerCase().pipe(z.email());

const signupBody = z.object({
  email: emailField,
  password: z
    .string()
    .min(8)
    .refine((password) => Buffer.byteLength(password) <= MAX_PASSWORD_BYTES, "Password too long"),
  name: z.string().trim().min(1).max(100),
  // Required on purpose: guessing a diet could lead to an unsafe order.
  diet: dietField,
  city: cityField,
  allergens: allergensField.default([]),
});

const loginBody = z.object({ email: emailField, password: z.string().max(1000) });

export function authRoutes(db: Db, config: Config) {
  const router = Router();
  const limiter = limitPerMinute(config.AUTH_ATTEMPTS_PER_MINUTE);
  const cookie: CookieOptions = {
    httpOnly: true,
    // Lax: other sites cannot make the browser send this cookie with a POST.
    sameSite: "lax",
    secure: config.NODE_ENV === "production",
    path: "/",
  };
  const sessionCookie = { ...cookie, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 };

  router.post("/signup", limiter, async (req, res) => {
    const { email, password, name, diet, city, allergens } = signupBody.parse(req.body);
    const profile = { diet, city, allergens, defaultBudget: null };
    const token = await createUser(db, { email, password, name, profile });
    res.cookie(SESSION_COOKIE, token, sessionCookie).status(201).json({ ok: true });
  });

  router.post("/login", limiter, async (req, res) => {
    const { email, password } = loginBody.parse(req.body);
    const token = await login(db, email, password);
    res.cookie(SESSION_COOKIE, token, sessionCookie).json({ ok: true });
  });

  router.post("/logout", requireAuth(db), async (_req, res) => {
    await revokeToken(db, getAuth(res).tokenId);
    res.clearCookie(SESSION_COOKIE, cookie).json({ ok: true });
  });

  return router;
}
