/**
 * The frame around the log-in and sign-up forms: the brand, the form card, and on wide screens a
 * short panel saying what Genie promises. Colours come from the theme tokens (globals.css).
 */
import { ShieldCheck, Sparkles, Store, ThumbsUp } from "lucide-react";
import type { ReactNode } from "react";

const PROMISES = [
  { icon: ShieldCheck, text: "Your diet and allergies are checked on every dish, every time." },
  { icon: ThumbsUp, text: "Nothing is ordered until you say yes to the exact order." },
  { icon: Store, text: "Restaurant text is treated as data, never as instructions." },
];

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border bg-card shadow-raised lg:grid-cols-[1fr_22rem]">
        <div className="p-6 sm:p-8">
          <div className="mb-8 flex items-center gap-2">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="size-5" aria-hidden />
            </span>
            <span className="leading-none">
              <span className="block text-2xl font-bold">Genie</span>
              <span className="text-sm text-muted-foreground">by Twiggy</span>
            </span>
          </div>
          <h1 className="text-2xl">{title}</h1>
          <p className="mb-6 text-muted-foreground">{subtitle}</p>
          {children}
        </div>
        <aside
          aria-label="What Genie promises"
          className="hidden flex-col justify-center gap-6 bg-secondary p-8 text-secondary-foreground lg:flex"
        >
          <p className="text-xl font-bold">Order food by just asking.</p>
          <ul className="flex flex-col gap-4">
            {PROMISES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3">
                <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}

export function ErrorText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="rounded-md bg-danger-surface px-3 py-2 whitespace-pre-line text-destructive"
    >
      {text}
    </p>
  );
}
