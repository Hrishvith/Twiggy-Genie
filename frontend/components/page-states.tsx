/**
 * The shared "in-between" screens and banners: loading, could-not-load with Retry, offline,
 * and session ended. Every page uses these, so the wording and look stay the same everywhere.
 */
import { CloudOff, Loader2, LogIn, WifiOff } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function PageLoading({ label }: { label: string }) {
  return (
    <div
      className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 p-8"
      role="status"
    >
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
      <p className="text-muted-foreground">{label}</p>
    </div>
  );
}

export function PageError({
  title = "Could not reach Twiggy",
  text = "Check your connection, then try again.",
  onRetry,
}: {
  title?: string;
  text?: string;
  onRetry: () => void;
}) {
  return (
    <div
      className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 p-8 text-center"
      role="alert"
    >
      <CloudOff className="size-8 text-destructive" aria-hidden />
      <h1 className="text-xl">{title}</h1>
      <p className="max-w-sm text-muted-foreground">{text}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

/** A thin bar under the header while the browser is offline. */
export function OfflineBanner() {
  return (
    <p
      role="status"
      className="flex items-center gap-2 border-b bg-warning-surface px-4 py-2 text-sm font-medium text-warning"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      You&apos;re offline. Sending is paused until you&apos;re back online.
    </p>
  );
}

/** Shown when the API says the login has expired (HTTP 401). */
export function SessionEnded() {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-danger-surface p-3"
    >
      <p className="flex-1 font-medium text-destructive">
        Your session ended. Log in again to continue.
      </p>
      <Button asChild size="sm">
        <Link href="/login">
          <LogIn /> Log in
        </Link>
      </Button>
    </div>
  );
}
