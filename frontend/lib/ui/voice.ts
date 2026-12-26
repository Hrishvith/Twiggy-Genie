"use client";
/**
 * Voice in and out with the browser's Web Speech API: no server, no cost.
 *
 * In: SpeechRecognition (Chrome and Edge call it webkitSpeechRecognition) in English (India) or
 * Hindi. What the user said lands in the message box, and they press send as usual, so a
 * misheard word is never sent on its own.
 * Out: speechSynthesis reads Genie's replies aloud when the speaker toggle is on.
 *
 * Browsers without support (Firefox has no recognition) simply do not show the mic button.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceLang = "en-IN" | "hi-IN";

// The parts of the Web Speech API we use. TypeScript's DOM types do not include them everywhere.
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, RecognitionCtor | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Microphone input. `onText` receives the words heard so far (final and in-progress). */
export function useVoiceInput(lang: VoiceLang, onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  // Checked after mounting: the server render has no window.
  useEffect(() => {
    setSupported(recognitionCtor() !== null);
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (event) => {
      let text = "";
      for (let i = 0; i < event.results.length; i++) text += event.results[i]![0].transcript;
      onText(text.trim());
    };
    r.onerror = (event) =>
      setError(event.error === "not-allowed" ? "Microphone access was blocked." : null);
    r.onend = () => setListening(false);
    recognition.current = r;
    setError(null);
    setListening(true);
    r.start();
  }, [lang, onText]);

  const stop = useCallback(() => recognition.current?.stop(), []);
  useEffect(() => () => recognition.current?.stop(), []);

  return { supported, listening, error, start, stop };
}

/** Plain words for reading aloud: no markdown marks, no raw ids or links. */
export function speakableText(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\((?:D|R)\d{3,4}\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hindi voice for Devanagari text, Indian English otherwise. */
export function voiceLangFor(text: string): VoiceLang {
  return /[ऀ-ॿ]/.test(text) ? "hi-IN" : "en-IN";
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string) {
  if (!canSpeak()) return;
  const words = speakableText(text);
  if (!words) return;
  const lang = voiceLangFor(words);
  const utterance = new SpeechSynthesisUtterance(words);
  utterance.lang = lang;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === lang);
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
