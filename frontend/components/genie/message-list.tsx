/**
 * The conversation: user bubbles on the right, Genie's text and tool cards on the left.
 * After a clarifying question (an ASK turn, see lib/agent/policy.ts) its options become buttons.
 * Screen readers hear each finished reply once, through a hidden live region.
 */
import { useEffect, useRef } from "react";
import { messageText } from "@/lib/agent/facts";
import type { GenieMessage } from "@/lib/agent/types";
import type { TraceEntry } from "@/lib/ui/derive";
import { clarifyOptions } from "@/lib/ui/quick-replies";
import { cn } from "@/lib/utils";
import { QuickReplies } from "./quick-replies";
import { RichText } from "./rich-text";
import { ToolResult } from "./tool-result";

/** A starter button on the empty chat: what it says, and the message it sends. */
export type Suggestion = { label: string; text: string };

export function MessageList({
  messages,
  trace,
  busy,
  onSend,
  empty,
  footer,
}: {
  messages: GenieMessage[];
  trace: TraceEntry[];
  busy: boolean;
  onSend: (text: string) => void;
  empty: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a Promise from scrollIntoView, and an effect must
  // return nothing or a clean-up function ("destroy is not a function" otherwise).
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, footer]);
  const entries = new Map(trace.map((e) => [e.id, e]));
  const last = messages.at(-1);
  const finished = !busy && last?.role === "assistant" ? last : undefined;
  const options = finished?.metadata?.move === "ASK" ? clarifyOptions(messageText(finished)) : [];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-6">
      {messages.length === 0 && empty}
      {messages.map((message) => (
        <div
          key={message.id}
          className={cn(
            "flex flex-col gap-2",
            message.role === "user" ? "items-end" : "items-start",
          )}
        >
          {message.parts.map((part, i) => {
            if (part.type === "text" && part.text.trim()) {
              return (
                <div
                  key={i}
                  className={cn(
                    "max-w-[85%] rounded-xl px-4 py-3",
                    message.role === "user"
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm border bg-card shadow-card",
                  )}
                >
                  {message.role === "user" ? part.text : <RichText text={part.text} />}
                </div>
              );
            }
            if (part.type === "dynamic-tool") {
              const entry = entries.get(part.toolCallId);
              return entry ? (
                <div key={i} className="w-full max-w-[min(100%,44rem)]">
                  <ToolResult entry={entry} busy={busy} onSend={onSend} />
                </div>
              ) : null;
            }
            return null;
          })}
        </div>
      ))}
      <QuickReplies options={options} disabled={busy} onSend={onSend} />
      {busy && last?.role === "user" && (
        <div
          className="flex w-fit items-center gap-1 rounded-xl border bg-card px-4 py-3"
          role="status"
          aria-label="Genie is thinking"
        >
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="size-2 animate-bounce rounded-full bg-primary"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      )}
      {footer}
      <p className="sr-only" aria-live="polite">
        {finished ? `Genie: ${messageText(finished)}` : ""}
      </p>
      <div ref={end} />
    </div>
  );
}
