/**
 * Which confirmation card is waiting for the user, worked out from the chat alone. The web UI
 * shows it; the evals' scripted user answers it. Uses the same facts as the gate.
 */
import {
  CART_CHANGING_TOOLS,
  conversationEvents,
  errorCode,
  isTool,
  lastIndexWhere,
  type ToolEvent,
} from "./facts";
import type { GenieMessage } from "./types";

/** The part of a preview_order result the cards need. */
export type PreviewSummary = {
  confirmation_id: string;
  restaurant: { id: string; name: string };
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  total: number;
  delivery_fee: number;
  eta_minutes: number;
  address: { line: string };
  requires_high_value_confirmation: boolean;
  over_profile_budget: boolean;
  profile_budget: number | null;
};

export type PendingConfirmation = {
  kind: "preview" | "high_value";
  preview: PreviewSummary;
} | null;

/**
 * Which confirmation card to show, if any. "preview": a preview the user has not answered yet.
 * "high_value": the server asked for the second confirmation and the user has not answered it.
 */
export function pendingConfirmation(messages: GenieMessage[]): PendingConfirmation {
  const events = conversationEvents(messages);
  const at = lastIndexWhere(events, (e) => isTool(e, "preview_order", true));
  if (at < 0) return null;
  const preview = (events[at] as ToolEvent).result as PreviewSummary;
  const after = events.slice(at + 1);
  const voided = after.some(
    (e) =>
      e.kind === "tool" && e.ok && (CART_CHANGING_TOOLS.has(e.name) || e.name === "place_order"),
  );
  if (voided) return null;
  const last = after.at(-1);
  if (!last) return { kind: "preview", preview };
  if (
    isTool(last, "place_order", false) &&
    errorCode(last) === "HIGH_VALUE_CONFIRMATION_REQUIRED"
  ) {
    return { kind: "high_value", preview };
  }
  // The gate refused because the user had not answered yet: still waiting for the yes.
  if (isTool(last, "place_order", false) && errorCode(last) === "USER_HAS_NOT_CONFIRMED") {
    return { kind: "preview", preview };
  }
  return null;
}
