/**
 * What the panels show, worked out from the chat messages alone: the latest cart, the pending
 * confirmation card, and the tool trace. Reuses facts.ts so the cards agree with the gate.
 */
import {
  CART_CHANGING_TOOLS,
  conversationEvents,
  errorCode,
  isTool,
  lastIndexWhere,
  type ToolEvent,
} from "@/lib/agent/facts";
import type { GenieMessage } from "@/lib/agent/types";
import type { Cart, Preview, ToolError } from "./shapes";

/** The cart as the most recent cart-returning tool left it. */
export function latestCart(messages: GenieMessage[]): Cart | undefined {
  const events = conversationEvents(messages);
  const at = lastIndexWhere(events, (e) => e.kind === "tool" && e.ok && !!e.result?.cart);
  return at < 0 ? undefined : ((events[at] as ToolEvent).result!.cart as Cart);
}

export type PendingConfirmation = { kind: "preview" | "high_value"; preview: Preview } | null;

/**
 * Which confirmation card to show, if any. "preview": a preview the user has not answered yet.
 * "high_value": the server asked for the second confirmation and the user has not answered it.
 */
export function pendingConfirmation(messages: GenieMessage[]): PendingConfirmation {
  const events = conversationEvents(messages);
  const at = lastIndexWhere(events, (e) => isTool(e, "preview_order", true));
  if (at < 0) return null;
  const preview = (events[at] as ToolEvent).result as Preview;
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

export type TraceEntry = {
  id: string;
  name: string;
  state: "running" | "ok" | "error" | "blocked";
  input: unknown;
  output: unknown;
  error?: ToolError | { code: string; message: string };
  ms?: number;
};

/** Every tool call in the chat, oldest first, with its duration from the data parts. */
export function traceEntries(messages: GenieMessage[]): TraceEntry[] {
  const durations = new Map<string, number>();
  const entries: TraceEntry[] = [];
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type === "data-tool-timing") durations.set(part.data.toolCallId, part.data.ms);
      if (part.type !== "dynamic-tool") continue;
      const base = {
        id: part.toolCallId,
        name: part.toolName,
        input: part.input,
        output: undefined,
      };
      if (part.state === "output-available") {
        const output = part.output as {
          isError?: boolean;
          structuredContent?: { error?: ToolError };
        };
        const error = output?.isError ? output.structuredContent?.error : undefined;
        const blocked = error?.details?.blocked_by === "genie_gate";
        entries.push({
          ...base,
          output: output?.structuredContent ?? output,
          state: error ? (blocked ? "blocked" : "error") : "ok",
          error,
        });
      } else if (part.state === "output-error") {
        entries.push({
          ...base,
          state: "error",
          error: { code: "TOOL_FAILED", message: part.errorText },
        });
      } else {
        entries.push({ ...base, state: "running" });
      }
    }
  }
  return entries.map((entry) => ({ ...entry, ms: durations.get(entry.id) }));
}

export function rupees(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}
