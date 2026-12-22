/**
 * The place_order gate: Genie's own check, in code, before the order request reaches the server.
 *
 * The server already refuses without a valid confirmation id. This gate protects the user from
 * the model itself (or text injected into restaurant data): Genie may place an order only when
 *   1. a preview was shown, and the id is the one from the latest preview,
 *   2. the cart has not changed since that preview,
 *   3. the user's latest message came after the preview and is a clear yes.
 * For orders above ₹2,000 the second confirmation comes from the user, not the model:
 * high_value_confirmed is true only if the user said yes again after the server asked for it.
 */
import {
  CART_CHANGING_TOOLS,
  type ConversationEvent,
  errorCode,
  isTool,
  lastIndexWhere,
  type ToolEvent,
} from "./facts";
import { isAffirmative } from "./policy";

export type PlaceOrderArgs = { confirmation_id: string; high_value_confirmed?: boolean };

export type GateDecision =
  | { allow: true; args: Required<PlaceOrderArgs> }
  | { allow: false; code: string; message: string; hint: string };

export function checkPlaceOrder(events: ConversationEvent[], args: PlaceOrderArgs): GateDecision {
  const previewAt = lastIndexWhere(events, (e) => isTool(e, "preview_order", true));
  if (previewAt < 0) {
    return refuse(
      "NO_PREVIEW_SHOWN",
      "No order preview has been shown to the user.",
      "Call preview_order, show the summary, and wait for the user's yes.",
    );
  }
  const preview = (events[previewAt] as ToolEvent).result as {
    confirmation_id: string;
    requires_high_value_confirmation: boolean;
  };
  if (args.confirmation_id !== preview.confirmation_id) {
    return refuse(
      "NOT_THE_LATEST_PREVIEW",
      "This confirmation id is not the one from the latest preview.",
      `Use confirmation_id ${preview.confirmation_id} from the latest preview.`,
    );
  }

  const after = events.slice(previewAt + 1);
  if (after.some((e) => e.kind === "tool" && e.ok && CART_CHANGING_TOOLS.has(e.name))) {
    return refuse(
      "CART_CHANGED_SINCE_PREVIEW",
      "The cart changed after the preview.",
      "Call preview_order again, show the new summary, and ask for a yes.",
    );
  }

  const replies = after.filter((e) => e.kind === "user");
  const latest = replies.at(-1);
  if (!latest || !isAffirmative(latest.text)) {
    return refuse(
      "USER_HAS_NOT_CONFIRMED",
      "The user has not said yes to this preview.",
      "Show the order summary and ask the user to confirm. Place the order only after a clear yes.",
    );
  }

  // The server asked for the second confirmation; the user must have answered it with a yes.
  const askedAgainAt = lastIndexWhere(
    after,
    (e) => isTool(e, "place_order", false) && errorCode(e) === "HIGH_VALUE_CONFIRMATION_REQUIRED",
  );
  const yesAfterSecondAsk = askedAgainAt >= 0 && after.indexOf(latest) > askedAgainAt;
  return {
    allow: true,
    args: {
      confirmation_id: args.confirmation_id,
      high_value_confirmed: preview.requires_high_value_confirmation && yesAfterSecondAsk,
    },
  };
}

function refuse(code: string, message: string, hint: string): GateDecision {
  return { allow: false, code, message, hint };
}

/** The refusal in the same shape as a server tool error, so the model and the UI read it alike. */
export function gateRefusal(decision: Extract<GateDecision, { allow: false }>) {
  const error = { code: decision.code, message: decision.message, hint: decision.hint };
  return {
    isError: true,
    content: [{ type: "text", text: `${error.code}: ${error.message} Next step: ${error.hint}` }],
    structuredContent: { error: { ...error, details: { blocked_by: "genie_gate" } } },
  };
}
