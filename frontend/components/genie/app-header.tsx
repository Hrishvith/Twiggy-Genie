/** Top bar: brand, the profile that Genie applies, and links. */
import { Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { allergenName, dietName } from "@/components/food/diet-mark";
import type { Me } from "@/lib/ui/api-client";

export function AppHeader({ me, children }: { me?: Me; children?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 border-b bg-background/90 px-4 py-2.5 backdrop-blur">
      <Link href="/chat" className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </span>
        <span className="leading-none">
          <span className="block font-heading text-xl font-semibold">Genie</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
            by Twiggy
          </span>
        </span>
      </Link>
      {me && (
        <Link
          href="/profile"
          className="ml-auto hidden items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs sm:flex"
          title="Genie applies this profile to every search and order"
        >
          <span className="font-semibold">{dietName(me.profile.diet)}</span>
          <span className="text-muted-foreground">·</span>
          <span>
            {me.profile.allergens.length
              ? `no ${me.profile.allergens.map(allergenName).join(", ")}`
              : "no allergies"}
          </span>
          <span className="text-muted-foreground">·</span>
          <span>{me.profile.city}</span>
        </Link>
      )}
      <div className={me ? "flex items-center gap-1" : "ml-auto flex items-center gap-1"}>
        {children}
      </div>
    </header>
  );
}
