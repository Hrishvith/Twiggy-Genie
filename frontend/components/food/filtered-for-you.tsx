/**
 * "Filtered for you: Veg only · no peanut · open now", shown above results, so the user sees
 * which safety rules the server applied and how much they hid. Words come from
 * lib/ui/filter-summary.ts and only from fields the API returned.
 */
import { ShieldCheck } from "lucide-react";

export function FilteredForYou({ rules, hidden }: { rules: string; hidden?: string }) {
  if (!rules && !hidden) return null;
  return (
    <p className="flex items-start gap-2 rounded-md bg-success-surface px-3 py-2 text-sm text-foreground">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      <span>
        <span className="font-semibold text-success">Filtered for you:</span> {rules || "no limits"}
        {hidden && <span className="text-muted-foreground"> · {hidden}</span>}
      </span>
    </p>
  );
}
