/**
 * POST /api/eval/token: part of the contest contract. Creates a fresh user with the given profile
 * and returns a bearer token for /mcp. Open to anyone, so it is rate-limited and the users it
 * makes are marked is_eval.
 */
import { Router } from "express";
import { z } from "zod";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { createEvalUser } from "../services/users";
import { limitPerMinute } from "./rate-limit";
import { allergensField, budgetField, cityField, dietField } from "./schemas";

const evalTokenBody = z.object({
  diet: dietField,
  allergens: allergensField.default([]),
  city: cityField.default("Bengaluru"),
  budget: budgetField.nullish(),
});

export function evalRoutes(db: Db, config: Config) {
  const router = Router();

  router.post("/token", limitPerMinute(config.EVAL_TOKENS_PER_MINUTE), async (req, res) => {
    const { diet, allergens, city, budget } = evalTokenBody.parse(req.body);
    const profile = { diet, allergens, city, defaultBudget: budget ?? null };
    res.json({ token: await createEvalUser(db, profile) });
  });

  return router;
}
