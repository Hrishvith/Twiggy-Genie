/** The message box. Enter sends, Shift+Enter adds a line. */
import { ArrowUp, Square } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function Composer({
  busy,
  onSend,
  onStop,
}: {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim() || busy) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <form
      className="flex items-end gap-2 border-t bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        rows={1}
        maxLength={1000}
        placeholder="What are you craving? (English, Hindi or Hinglish)"
        aria-label="Message Genie"
        className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border bg-card px-4 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 field-sizing-content"
      />
      {busy ? (
        <Button type="button" size="icon-lg" variant="outline" onClick={onStop} aria-label="Stop">
          <Square className="size-4" />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon-lg"
          disabled={!text.trim()}
          aria-label="Send"
          className="rounded-full"
        >
          <ArrowUp className="size-5" />
        </Button>
      )}
    </form>
  );
}
