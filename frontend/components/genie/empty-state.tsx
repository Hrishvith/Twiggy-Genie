/**
 * The empty chat: what to ask, four tappable prompts for this user (lib/ui/starter-prompts.ts),
 * "your usual" when the server offers one, and the three promises a first-time visitor (or a
 * judge) should understand in ten seconds.
 */
import { Hand, Search, ShieldCheck } from "lucide-react";
import type { Suggestion } from "./message-list";

const PROMISES = [
  {
    icon: Search,
    title: "Real menus, real tools",
    text: "Genie searches and orders through Twiggy's MCP tools. Watch each call in the Tool trace.",
  },
  {
    icon: ShieldCheck,
    title: "Your rules, enforced by the server",
    text: "Your diet and allergies are checked on every add and every order, not just by the AI.",
  },
  {
    icon: Hand,
    title: "Nothing without your yes",
    text: "You see the full order first. Above ₹2,000 you confirm twice.",
  },
];

export function EmptyState({
  name,
  suggestions,
  onSend,
}: {
  name: string;
  suggestions: Suggestion[];
  onSend: (text: string) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-4">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl sm:text-4xl">What do you feel like eating?</h1>
        <p className="text-muted-foreground">
          Hi {name.split(" ")[0]}. Ask in English, Hindi or Hinglish, or tap one of these.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {suggestions.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onSend(s.text)}
            className="min-h-12 rounded-lg border bg-card px-4 py-3 text-left font-medium shadow-card transition-colors hover:border-primary hover:text-primary"
          >
            {s.label}
          </button>
        ))}
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex flex-col gap-1 rounded-lg bg-muted p-4">
            <Icon className="size-5 text-primary" aria-hidden />
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
