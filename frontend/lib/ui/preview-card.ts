/**
 * What the confirmation card under the chat should show, worked out from the chat's facts
 * (lib/agent/facts.ts, the same list the place_order gate reads). This only decides how the card
 * LOOKS; the gate and the server still decide whether an order can be placed.
 *
 *   step "confirm"     the order summary with "Yes, place order"
 *   step "high_value"  the separate second step for totals above ₹2,000
 *   status "open"      the buttons work
 *   status "stale"     the cart changed after this preview: buttons off, "Refresh preview"
 *   status "expired"   the server said the preview expired (the card's own clock also expires it)
 * null: no card (no preview yet, or the order was placed).
 *
 * The card stays open while the preview is still valid, even after other messages ("make it
 * two" that changed nothing): the gate would still accept a yes to it, so the button should work.
 */
import type { PreviewSummary } from "../agent/confirmation";
import {
  CART_CHANGING_TOOLS,
  type ConversationEvent,
  conversationEvents,
  errorCode,
  isTool,
  lastIndexWhere,
  type ToolEvent,
} from "../agent/facts";
import type { GenieMessage } from "../agent/types";

export type CardPreview = PreviewSummary & { expires_at: string };

export type PreviewCard = {
  preview: CardPreview;
  step: "confirm" | "high_value";
  status: "open" | "stale" | "expired";
} | null;

export function previewCard(
  messages: GenieMessage[],
  options: { handEdited: boolean },
): PreviewCard {
  return previewCardFromEvents(conversationEvents(messages), options);
}

export function previewCardFromEvents(
  events: ConversationEvent[],
  { handEdited }: { handEdited: boolean },
): PreviewCard {
  const at = lastIndexWhere(events, (e) => isTool(e, "preview_order", true));
  if (at < 0) return null;
  const preview = (events[at] as ToolEvent).result as CardPreview;
  const after = events.slice(at + 1);
  const placeError = (codes: string[]) =>
    after.some((e) => isTool(e, "place_order", false) && codes.includes(errorCode(e) ?? ""));

  if (after.some((e) => isTool(e, "place_order", true))) return null; // placed: the tracker shows
  const cartChanged = after.some(
    (e) => e.kind === "tool" && e.ok && CART_CHANGING_TOOLS.has(e.name),
  );
  if (handEdited || cartChanged || placeError(["PREVIEW_STALE"])) {
    return { preview, step: "confirm", status: "stale" };
  }
  if (placeError(["CONFIRMATION_EXPIRED", "CONFIRMATION_NOT_FOUND"])) {
    return { preview, step: "confirm", status: "expired" };
  }

  // The server asked for the second confirmation (over ₹2,000): show step 2 on its own.
  const secondStep = placeError(["HIGH_VALUE_CONFIRMATION_REQUIRED"]);
  return { preview, step: secondStep ? "high_value" : "confirm", status: "open" };
}

/** Whole seconds left before a preview expires (0 when it has). */
export function secondsLeft(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
}

/** 272 → "4:32". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
