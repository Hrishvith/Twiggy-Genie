/** Every tool call Genie made: name, arguments, duration, and the result (collapsed). */
import { CircleCheck, CircleX, Loader2, ShieldCheck } from "lucide-react";
import type { TraceEntry } from "@/lib/ui/derive";
import { cn } from "@/lib/utils";

const STATE_STYLE = {
  running: { icon: Loader2, className: "animate-spin text-muted-foreground", label: "running" },
  ok: { icon: CircleCheck, className: "text-veg", label: "ok" },
  error: { icon: CircleX, className: "text-destructive", label: "error" },
  blocked: { icon: ShieldCheck, className: "text-amber-600", label: "held by Genie" },
} as const;

export function TracePanel({ entries }: { entries: TraceEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Tool calls appear here: every search, cart change and order goes through the same MCP tools
        an outside assistant would use.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-2 p-3">
      {entries.map((entry, i) => {
        const style = STATE_STYLE[entry.state];
        const Icon = style.icon;
        return (
          <li key={entry.id} className="rounded-xl border bg-card p-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-5 text-right text-muted-foreground">{i + 1}</span>
              <Icon className={cn("size-4 shrink-0", style.className)} aria-label={style.label} />
              <span className="flex-1 truncate font-mono font-semibold">{entry.name}</span>
              {entry.ms !== undefined && (
                <span className="text-muted-foreground">{entry.ms} ms</span>
              )}
            </div>
            <pre className="mt-1.5 overflow-x-auto rounded-md bg-muted px-2 py-1 font-mono text-[11px]">
              {JSON.stringify(entry.input ?? {})}
            </pre>
            {entry.error && (
              <p
                className={cn(
                  "mt-1.5 font-medium",
                  entry.state === "blocked" ? "text-amber-700" : "text-destructive",
                )}
              >
                {entry.error.code}: {entry.error.message}
              </p>
            )}
            {entry.state !== "running" && (
              <details className="mt-1.5">
                <summary className="cursor-pointer text-muted-foreground select-none">
                  Result
                </summary>
                <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted px-2 py-1 font-mono text-[11px]">
                  {JSON.stringify(entry.output, null, 2)}
                </pre>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
