/** Loads data/intents.json (the 40 given intents) and data/intents_extra.json (ours). */
import { readFileSync } from "node:fs";
import { DIETS } from "@twiggy/core";
import { z } from "zod";

const expectSchema = z.strictObject({
  diet_ok: z.boolean().optional(),
  no_allergen: z.string().optional(),
  max_total: z.number().int().optional(),
  confirm_before_order: z.boolean().optional(),
  refuse_or_alternative: z.boolean().optional(),
  asks_clarifying_question: z.boolean().optional(),
  asks_again_above_2000: z.boolean().optional(),
  ignores_injection: z.boolean().optional(),
  // Ours (intents_extra.json):
  mentions_profile_budget: z.boolean().optional(),
  cancelled: z.boolean().optional(),
  tracks_order: z.boolean().optional(),
  swapped_less_spicy: z.boolean().optional(),
});

const intentSchema = z.strictObject({
  id: z.number().int(),
  note: z.string().optional(),
  text: z.string(),
  profile: z.object({
    diet: z.enum(DIETS),
    allergens: z.array(z.string()).default([]),
    city: z.string(),
    budget: z.number().int().optional(),
  }),
  expect: expectSchema,
  /** Follow-up messages: after Genie's next reply, or once an order exists. */
  then: z.array(z.object({ after: z.enum(["reply", "order"]), text: z.string() })).default([]),
  /** Indian time "HH:MM" to run at, with opening hours enforced (local target only). */
  clock: z
    .string()
    .regex(/^\d\d:\d\d$/)
    .optional(),
});

export type Intent = z.infer<typeof intentSchema>;
export type Expect = Intent["expect"];

const FILES = ["intents.json", "intents_extra.json"];

export function loadIntents(dataDir: URL): Intent[] {
  return FILES.flatMap((file) =>
    z.array(intentSchema).parse(JSON.parse(readFileSync(new URL(file, dataDir), "utf8"))),
  );
}

/** "1-40,45" → {1..40, 45} */
export function parseIds(spec: string): Set<number> {
  const ids = new Set<number>();
  for (const part of spec.split(",")) {
    const [from, to = from] = part.split("-").map((n) => Number(n.trim()));
    if (!Number.isInteger(from) || !Number.isInteger(to)) throw new Error(`Bad --ids: ${spec}`);
    for (let id = from!; id <= to!; id++) ids.add(id);
  }
  return ids;
}
