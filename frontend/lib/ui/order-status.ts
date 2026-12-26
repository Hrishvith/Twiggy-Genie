/**
 * Live order updates as chat messages. The tracker card receives the order's status over SSE;
 * this turns every step the order has reached into one short message with its time, so the chat
 * reads like a conversation ("Out for delivery, about 12 min to go") and survives a page reload.
 */
import type { Tracking } from "./shapes";

/** Plain names for each order status, used by the tracker and the orders page. */
export const STATUS_LABELS: Record<string, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export type StatusMessage = { status: string; at: string; text: string };

const TEXT: Record<string, string> = {
  PLACED: "Order placed. Waiting for the restaurant to accept it.",
  ACCEPTED: "The restaurant accepted your order.",
  PREPARING: "Your food is being prepared.",
  OUT_FOR_DELIVERY: "Out for delivery.",
  DELIVERED: "Delivered. Enjoy your meal!",
};

export function statusMessages(tracking: Tracking): StatusMessage[] {
  const reached = tracking.timeline.filter((step) => step.reached);
  const messages = reached.map((step) => ({
    status: step.status,
    at: step.at,
    text: TEXT[step.status] ?? step.status,
  }));
  const last = messages.at(-1);
  if (tracking.status === "CANCELLED") {
    messages.push({
      status: "CANCELLED",
      at: last?.at ?? tracking.placed_at,
      text: "Order cancelled.",
    });
  } else if (last && last.status !== "DELIVERED" && tracking.eta_remaining_minutes > 0) {
    last.text += ` About ${tracking.eta_remaining_minutes} min to go.`;
  }
  return messages;
}

/** "14:05" in Indian time. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
}
