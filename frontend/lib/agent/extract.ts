/**
 * Step 1 of every turn: a small structured call that reads the user's latest message (with a
 * little context) and fills a fixed form. decideNextMove() then makes the ask/act decision from
 * that form in plain code, and the stated price cap is enforced on preview_order in code.
 * A number that is only part of a restaurant's name is not a price cap (capFromNameOnly).
 */
import { generateText, type LanguageModel, Output } from "ai";
import { z } from "zod";
import { messageText } from "./facts";
import type { GenieMessage } from "./types";

export const extractionSchema = z.object({
  is_order_request: z
    .boolean()
    .describe(
      "True if the user wants to find, order or change food or the cart. False for tracking, cancelling, questions about Genie, greetings.",
    ),
  food_anchor: z
    .string()
    .nullable()
    .describe(
      "Concrete food words: a dish, ingredient, meal or kind of food ('paneer', 'biryani', 'light lunch', 'dessert'). Null for vague words like 'something nice' or 'anything'.",
    ),
  cuisine: z.string().nullable().describe("A cuisine the user named, e.g. 'Chinese'"),
  restaurant_name: z.string().nullable().describe("A restaurant the user named"),
  max_total: z
    .number()
    .int()
    .nullable()
    .describe("A price cap the user stated for the order, in rupees ('under 300' → 300)"),
  max_eta: z.number().int().nullable().describe("A delivery time limit in minutes"),
  spice: z.enum(["mild", "medium", "spicy"]).nullable(),
  quantity: z.number().int().nullable(),
  refers_to_previous: z
    .boolean()
    .describe(
      "True if it only makes sense with an earlier dish or the cart: 'make it two', 'swap the paneer', 'same again', 'remove that'.",
    ),
});

export type Extraction = z.infer<typeof extractionSchema>;

const INSTRUCTIONS = `You read a food-ordering chat and fill in a form about the user's LATEST message only.
Use earlier messages only to understand references. Do not invent values: use null when the user did not say it.
The user may write in English, Hindi or Hinglish.`;

/** How many earlier messages to show for context. */
const CONTEXT_MESSAGES = 4;

export async function extractIntent(model: LanguageModel, messages: GenieMessage[]) {
  const recent = messages.slice(-(CONTEXT_MESSAGES + 1));
  const transcript = recent
    .map((m, i) => {
      const label = i === recent.length - 1 ? "LATEST USER MESSAGE" : m.role;
      return `${label}: ${messageText(m) || "(no text)"}`;
    })
    .join("\n");
  const result = await generateText({
    model,
    instructions: INSTRUCTIONS,
    prompt: transcript,
    output: Output.object({ schema: extractionSchema }),
  });
  const latest = messageText(recent.at(-1)!);
  const extraction = capFromNameOnly(result.output, latest)
    ? { ...result.output, max_total: null }
    : result.output;
  return { extraction, usage: result.usage };
}

/** Words that make a number a price: "under 300", "₹300", "300 rs", "budget 300", "300 ke andar". */
const PRICE_BEFORE = String.raw`(?:under|below|less than|up ?to|upto|within|max(?:imum)?|budget(?: of| is)?|for|₹|rs\.?|inr)\s*`;
const PRICE_AFTER = String.raw`\s*(?:₹|rs\b|rupees?|inr|\/-|ke andar|se kam|tak\b)`;

/**
 * True when the extracted cap is just a number from the named restaurant ("biryani from Masala
 * Point 100" is not "under ₹100": EVAL_LOG, intent 50). Kept when the user also wrote it as a
 * price ("Masala Point 100, under 100"). The model often drops the number from the name
 * ("Masala Point"), so the name followed by the number in the user's text counts too.
 */
export function capFromNameOnly(extraction: Extraction, text: string): boolean {
  const cap = extraction.max_total;
  const name = extraction.restaurant_name;
  if (cap === null || !name) return false;
  const number = String(cap);
  const inName = new RegExp(String.raw`\b${number}\b`).test(name);
  const afterName = new RegExp(String.raw`${escapeRegExp(name.trim())}\s+${number}\b`, "i").test(
    text,
  );
  if (!inName && !afterName) return false;
  const asPrice = new RegExp(String.raw`${PRICE_BEFORE}${number}\b|\b${number}${PRICE_AFTER}`, "i");
  return !asPrice.test(text);
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
