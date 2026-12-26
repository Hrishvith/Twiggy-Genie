/** The frame around the log-in and sign-up forms, with the 3D pizza scene behind them. */
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { SceneBackground } from "@/components/scene/scene-background";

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
    <main className="flex min-h-dvh items-start justify-center bg-[radial-gradient(circle_at_top,var(--accent),transparent_60%)] px-4 py-10 sm:items-center lg:justify-start lg:pl-[9vw]">
      <SceneBackground variant="full" />
      <div className="w-full max-w-md rounded-3xl border bg-card/90 p-6 shadow-sm backdrop-blur-sm sm:p-8">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </span>
          <span className="font-heading text-2xl font-semibold">Genie</span>
        </div>
        <h1 className="font-heading text-2xl font-semibold">{title}</h1>
        <p className="mb-6 text-sm text-muted-foreground">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}

export function ErrorText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="whitespace-pre-line rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {text}
    </p>
  );
}
