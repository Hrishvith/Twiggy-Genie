/** The conversation: user bubbles on the right, Genie's text and tool cards on the left. */
import { useEffect, useRef } from "react";
import type { GenieMessage } from "@/lib/agent/types";
import type { TraceEntry } from "@/lib/ui/derive";
import { cn } from "@/lib/utils";
import { RichText } from "./rich-text";
import { ToolResult } from "./tool-result";

/** A starter button on the empty chat: what it says, and the message it sends. */
export type Suggestion = { label: string; text: string };

export function MessageList({
  messages,
  trace,
  name,
  busy,
  onSend,
  footer,
  suggestions,
}: {
  suggestions: Suggestion[];
  messages: GenieMessage[];
  trace: TraceEntry[];
  name: string;
  busy: boolean;
  onSend: (text: string) => void;
  footer?: React.ReactNode;
}) {
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a Promise from scrollIntoView, and an effect must
  // return nothing or a clean-up function ("destroy is not a function" otherwise).
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, footer]);
  const entries = new Map(trace.map((e) => [e.id, e]));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5">
      {messages.length === 0 && (
        <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-4 text-center">
          <p className="font-heading text-3xl font-semibold">Hi {name.split(" ")[0]}, hungry?</p>
          <p className="text-sm text-muted-foreground">
            Tell me what you feel like. I only show food that fits your diet and allergies, and I
            never order without your yes.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {suggestions.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => onSend(s.text)}
                className="rounded-full border bg-card px-3 py-1.5 text-sm transition hover:border-primary hover:text-primary"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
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
                    "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                    message.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border bg-card",
                  )}
                >
                  {message.role === "user" ? part.text : <RichText text={part.text} />}
                </div>
              );
            }
            if (part.type === "dynamic-tool") {
              const entry = entries.get(part.toolCallId);
              return entry ? (
                <div key={i} className="w-full max-w-[min(100%,40rem)]">
                  <ToolResult entry={entry} onSend={onSend} />
                </div>
              ) : null;
            }
            return null;
          })}
        </div>
      ))}
      {busy && messages.at(-1)?.role === "user" && (
        <div
          className="flex items-center gap-1 rounded-2xl border bg-card px-4 py-3"
          aria-label="Genie is thinking"
        >
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="size-1.5 animate-bounce rounded-full bg-primary"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      )}
      {footer}
      <div ref={end} />
    </div>
  );
}
