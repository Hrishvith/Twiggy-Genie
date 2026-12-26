/**
 * Turns the chat history into a flat, ordered list of facts: what the user said and which tools
 * ran with what result. The gate, the policy and the UI cards all read this list, so they agree
 * on what happened. Pure functions: also used in the browser.
 */
import type { GenieMessage } from "./types";

export type UserEvent = { kind: "user"; text: string };
export type ToolEvent = {
  kind: "tool";
  name: string;
  input: unknown;
  ok: boolean;
  /** The tool's structuredContent: the success fields, or { error }. */
  result: Record<string, unknown> | undefined;
};
export type ConversationEvent = UserEvent | ToolEvent;

/** Tools that change the cart: any of them voids an earlier preview. */
export const CART_CHANGING_TOOLS = new Set(["add_to_cart", "update_cart_item", "clear_cart"]);

export function conversationEvents(messages: GenieMessage[]): ConversationEvent[] {
  const events: ConversationEvent[] = [];
  for (const message of messages) {
    if (message.role === "user") events.push({ kind: "user", text: messageText(message) });
    if (message.role !== "assistant") continue;
    for (const part of message.parts) {
      if (part.type !== "dynamic-tool") continue;
      if (part.state === "output-available") {
        events.push(toolEvent(part.toolName, part.input, part.output));
      } else if (part.state === "output-error") {
        events.push({
          kind: "tool",
          name: part.toolName,
          input: part.input,
          ok: false,
          result: undefined,
        });
      }
    }
  }
  return events;
}

/** One tool run, from the raw MCP result ({ content, structuredContent, isError }). */
export function toolEvent(name: string, input: unknown, output: unknown): ToolEvent {
  const result = output as { isError?: boolean; structuredContent?: Record<string, unknown> };
  return {
    kind: "tool",
    name,
    input,
    ok: result?.isError !== true,
    result: result?.structuredContent,
  };
}

export function messageText(message: GenieMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .trim();
}

export function errorCode(event: ToolEvent): string | undefined {
  const error = event.result?.error as { code?: string } | undefined;
  return error?.code;
}

export function lastIndexWhere<T>(items: T[], test: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (test(items[i]!)) return i;
  return -1;
}

export function isTool(event: ConversationEvent, name: string, ok?: boolean): event is ToolEvent {
  return event.kind === "tool" && event.name === name && (ok === undefined || event.ok === ok);
}
