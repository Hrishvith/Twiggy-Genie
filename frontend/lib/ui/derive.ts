/**
 * What the panels show, worked out from the chat messages alone: the latest cart and the tool
 * trace. The pending confirmation card comes from lib/agent/confirmation.ts, which uses the same
 * facts as the gate.
 */
import { conversationEvents, lastIndexWhere, type ToolEvent } from "@/lib/agent/facts";
import type { GenieMessage } from "@/lib/agent/types";
import type { Cart, ToolError } from "./shapes";

export { type PendingConfirmation, pendingConfirmation } from "@/lib/agent/confirmation";

/** The cart as the most recent cart-returning tool left it. */
export function latestCart(messages: GenieMessage[]): Cart | undefined {
  const events = conversationEvents(messages);
  const at = lastIndexWhere(events, (e) => e.kind === "tool" && e.ok && !!e.result?.cart);
  return at < 0 ? undefined : ((events[at] as ToolEvent).result!.cart as Cart);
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
