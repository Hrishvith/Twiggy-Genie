/**
 * The message box. Enter sends, Shift+Enter adds a line. The mic (when the browser supports it)
 * fills the box with what it hears, in English or Hindi; the user still presses send.
 * While offline the send button is off (the banner above explains why).
 */
import { ArrowUp, Mic, MicOff, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useVoiceInput, type VoiceLang } from "@/lib/ui/voice";

export function Composer({
  busy,
  offline = false,
  onSend,
  onStop,
}: {
  busy: boolean;
  /** Offline: typing still works, sending waits until the connection is back. */
  offline?: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState("");
  const [lang, setLang] = useState<VoiceLang>("en-IN");
  // Words heard are added after whatever was already typed when the mic started.
  const typed = useRef("");
  const heard = useCallback(
    (words: string) => setText(typed.current ? `${typed.current} ${words}` : words),
    [],
  );
  const voice = useVoiceInput(lang, heard);
  const send = () => {
    if (!text.trim() || busy || offline) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <>
      {voice.error && <p className="px-4 pt-2 text-sm text-destructive">{voice.error}</p>}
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
          placeholder="What are you craving?"
          aria-label="Message Genie"
          className="max-h-40 min-h-12 flex-1 resize-none rounded-xl border border-input bg-card px-4 py-3 text-base outline-none field-sizing-content"
        />
        {voice.supported && (
          <div className="flex flex-col items-center gap-0.5">
            <Button
              type="button"
              size="icon-lg"
              variant={voice.listening ? "default" : "outline"}
              className="rounded-full"
              aria-label={voice.listening ? "Stop listening" : "Speak your message"}
              aria-pressed={voice.listening}
              onClick={() => {
                if (voice.listening) return voice.stop();
                typed.current = text.trim();
                voice.start();
              }}
            >
              {voice.listening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
            </Button>
            <button
              type="button"
              className="touch-target rounded-sm text-xs font-semibold text-muted-foreground hover:text-primary"
              onClick={() => setLang(lang === "en-IN" ? "hi-IN" : "en-IN")}
              aria-label={`Voice language: ${lang === "en-IN" ? "English" : "Hindi"}. Click to switch.`}
            >
              {lang === "en-IN" ? "EN" : "हिंदी"}
            </button>
          </div>
        )}
        {busy ? (
          <Button type="button" size="icon-lg" variant="outline" onClick={onStop} aria-label="Stop">
            <Square className="size-4" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon-lg"
            disabled={!text.trim() || offline}
            aria-label={offline ? "Send (offline)" : "Send"}
            className="rounded-full"
          >
            <ArrowUp className="size-5" />
          </Button>
        )}
      </form>
    </>
  );
}
