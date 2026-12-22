/**
 * Step 1 of every turn: a small structured call that reads the user's latest message (with a
 * little context) and fills a fixed form. decideNextMove() then makes the ask/act decision from
 * that form in plain code, and the stated price cap is enforced on preview_order in code.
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
  return { extraction: result.output, usage: result.usage };
}
