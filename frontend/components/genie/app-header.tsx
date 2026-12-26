/** Top bar: the brand on the left, the page's buttons on the right. */
import { Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 border-b bg-background px-4 py-2">
      <Link href="/chat" className="flex items-center gap-2 rounded-md">
        <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <span className="leading-none">
          <span className="block text-xl font-bold">Genie</span>
          <span className="text-xs text-muted-foreground">by Twiggy</span>
        </span>
      </Link>
      <div className="ml-auto flex items-center gap-1">{children}</div>
    </header>
  );
}
