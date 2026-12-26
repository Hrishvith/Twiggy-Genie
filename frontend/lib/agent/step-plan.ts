/**
 * What each model step inside one reply may do. Stops the model looping (EVAL_LOG: intents 34
 * and 50: after "you choose" on an impossible request it searched, previewed, searched again and
 * cleared the cart until the step limit, then had no words left).
 *
 * Rules, checked in this order before every step:
 *   1. The last step gets no tools: it must answer.
 *   2. Once this reply has a preview (and nothing changed the cart after it), only place_order
 *      stays, and gate.ts still refuses it until the user says yes: show the preview, ask for yes.
 *   3. Once the server refused this reply's preview (and nothing changed the cart after it), no
 *      more tools: explain why, from the server's own error hint, and offer the closest safe
 *      option. Without this the model tried again and again until the last step (EVAL_LOG:
 *      intents 34 and 50, where every preview was over the cap or the restaurant was closed).
 *   4. After SEARCH_LIMIT searches or menu reads in this reply, search and menu are taken away:
 *      pick the closest safe option already found, or say nothing matches.
 * These only take tools away, so no safety rule depends on them.
 */
import type { ToolEvent } from "./facts";

/** Model steps per reply (each step may call tools). */
export const MAX_STEPS = 8;
/** Searches and menu reads per reply before the model must decide. */
export const SEARCH_LIMIT = 4;

export const LAST_STEP_INSTRUCTION =
  "You have no tools left in this reply. Answer the user now in words: say what you found and what they can do next.";
export const PREVIEW_READY_INSTRUCTION =
  "The order preview is ready. Do not search or change the cart again in this reply: show the preview (items, total, ETA, address) and ask the user to confirm.";
/** The refusal comes from our own server (code and hint), never from restaurant text. */
export const previewRefusedInstruction = (code: string, hint: string) =>
  `The order preview was refused (${code}: ${hint}). Do not try again in this reply: tell the user in plain words why, and offer the closest safe option.`;
export const SEARCHED_ENOUGH_INSTRUCTION =
  "You have searched enough in this reply. Use what you already found: add the closest safe option and preview it, or tell the user nothing matches and offer the closest safe alternative.";

const SEARCH_TOOLS = ["search_restaurants", "get_menu"];
/** Tools that change the cart or the order. */
const CART_TOOLS = [
  "add_to_cart",
  "update_cart_item",
  "clear_cart",
  "preview_order",
  "place_order",
];

/** The last cart or order change in this reply that worked, if any. */
export function lastCartChange(turnEvents: ToolEvent[]): ToolEvent | undefined {
  return turnEvents.findLast((e) => e.ok && CART_TOOLS.includes(e.name));
}

type ToolError = { code?: string; hint?: string };

/** The error of this reply's last preview, if it was refused and nothing in the cart changed since. */
export function refusedPreview(turnEvents: ToolEvent[]): ToolError | undefined {
  const last = turnEvents.findLast((e) => CART_TOOLS.includes(e.name));
  if (last?.name !== "preview_order" || last.ok) return undefined;
  return (last.result?.error as ToolError | undefined) ?? {};
}

export type StepPlan = { activeTools?: string[]; instruction?: string };

export function planStep(
  stepNumber: number,
  turnEvents: ToolEvent[],
  toolNames: string[],
): StepPlan {
  if (stepNumber >= MAX_STEPS - 1) return { activeTools: [], instruction: LAST_STEP_INSTRUCTION };
  if (lastCartChange(turnEvents)?.name === "preview_order") {
    return {
      activeTools: toolNames.filter((name) => name === "place_order"),
      instruction: PREVIEW_READY_INSTRUCTION,
    };
  }
  const refused = refusedPreview(turnEvents);
  if (refused) {
    return {
      activeTools: [],
      instruction: previewRefusedInstruction(
        refused.code ?? "ERROR",
        refused.hint ?? "see the tool result",
      ),
    };
  }
  const searches = turnEvents.filter((e) => SEARCH_TOOLS.includes(e.name)).length;
  if (searches >= SEARCH_LIMIT) {
    return {
      activeTools: toolNames.filter((name) => !SEARCH_TOOLS.includes(name)),
      instruction: SEARCHED_ENOUGH_INSTRUCTION,
    };
  }
  return {};
}
