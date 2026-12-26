/**
 * Every tool call Genie made, in plain words ("Add 1 × Masala Dosa" → "Cart: 1 item · ₹272"),
 * with the tool name and duration. "Details" lists the useful facts of the result in plain words.
 * Developer view (open /chat?debug=1): each card also shows the raw MCP arguments and result,
 * for the code walkthrough and for debugging. Normal users never see JSON.
 */
import { CircleCheck, CircleX, Loader2, ShieldCheck } from "lucide-react";
import type { TraceEntry } from "@/lib/ui/derive";
import { refusalText, traceDetails, traceLabel } from "@/lib/ui/trace-label";
import { cn } from "@/lib/utils";

const STATE_STYLE = {
  running: { icon: Loader2, className: "animate-spin text-muted-foreground", label: "running" },
  ok: { icon: CircleCheck, className: "text-veg", label: "ok" },
  error: { icon: CircleX, className: "text-destructive", label: "error" },
  blocked: { icon: ShieldCheck, className: "text-amber-600", label: "held by Genie" },
} as const;

export function TracePanel({ entries, debug = false }: { entries: TraceEntry[]; debug?: boolean }) {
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
        const label = traceLabel(entry.name, entry.input, entry.output);
        const details =
          entry.state === "running" ? [] : traceDetails(entry.name, entry.output, entry.error);
        return (
          <li key={entry.id} className="rounded-xl border bg-card p-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-5 text-right text-muted-foreground">{i + 1}</span>
              <Icon className={cn("size-4 shrink-0", style.className)} aria-label={style.label} />
              <span className="flex-1 text-[13px] font-semibold">{label.action}</span>
              {entry.ms !== undefined && (
                <span className="shrink-0 text-muted-foreground">{entry.ms} ms</span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 pl-11">
              {label.outcome && entry.state === "ok" && (
                <span className="text-foreground/80">{label.outcome}</span>
              )}
              <span className="font-mono text-[10px] text-muted-foreground">
                {entry.name}
                {entry.error && ` · ${entry.error.code}`}
              </span>
            </div>
            {entry.error && (
              <p
                className={cn(
                  "mt-1.5 pl-11 font-medium",
                  entry.state === "blocked" ? "text-amber-700" : "text-destructive",
                )}
              >
                {refusalText(entry.error.code, entry.error.message)}
              </p>
            )}
            {details.length > 0 && (
              <details className="mt-1.5 pl-11">
                <summary className="cursor-pointer text-muted-foreground select-none">
                  Details
                </summary>
                <ul className="mt-1 flex flex-col gap-0.5 text-foreground/80">
                  {details.map((line, n) => (
                    <li key={n}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
            {debug && <RawData entry={entry} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Developer view only: the exact arguments sent to the MCP tool and the result it returned. */
function RawData({ entry }: { entry: TraceEntry }) {
  return (
    <details className="mt-1.5 pl-11">
      <summary className="cursor-pointer font-mono text-[10px] text-muted-foreground uppercase select-none">
        Raw MCP data
      </summary>
      <p className="mt-1 text-[10px] text-muted-foreground uppercase">Arguments</p>
      <pre className="rounded-md bg-muted px-2 py-1 font-mono text-[11px] break-all whitespace-pre-wrap">
        {JSON.stringify(entry.input ?? {}, null, 2)}
      </pre>
      <p className="mt-1 text-[10px] text-muted-foreground uppercase">
        {entry.error ? "Error" : "Result"}
      </p>
      <pre className="max-h-64 overflow-y-auto rounded-md bg-muted px-2 py-1 font-mono text-[11px] break-all whitespace-pre-wrap">
        {JSON.stringify(entry.error ?? entry.output ?? null, null, 2)}
      </pre>
    </details>
  );
}
