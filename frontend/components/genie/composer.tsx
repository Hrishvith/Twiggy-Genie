/**
 * The message box. Enter sends, Shift+Enter adds a line. The mic (when the browser supports it)
 * fills the box with what it hears, in English or Hindi; the user still presses send.
 */
import { ArrowUp, Mic, MicOff, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useVoiceInput, type VoiceLang } from "@/lib/ui/voice";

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
  const [lang, setLang] = useState<VoiceLang>("en-IN");
  // Words heard are added after whatever was already typed when the mic started.
  const typed = useRef("");
  const heard = useCallback(
    (words: string) => setText(typed.current ? `${typed.current} ${words}` : words),
    [],
  );
  const voice = useVoiceInput(lang, heard);
  const send = () => {
    if (!text.trim() || busy) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <>
      {voice.error && <p className="px-3 pt-2 text-xs text-destructive">{voice.error}</p>}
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
              className="text-[10px] font-medium text-muted-foreground hover:text-primary"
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
            disabled={!text.trim()}
            aria-label="Send"
            className="rounded-full"
          >
            <ArrowUp className="size-5" />
          </Button>
        )}
      </form>
    </>
  );
}
