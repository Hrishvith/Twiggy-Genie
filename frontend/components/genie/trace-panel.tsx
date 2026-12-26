/**
 * Every tool call Genie made, in plain words ("Add 1 × Masala Dosa" → "Cart: 1 item · ₹272"),
 * with its status, the MCP tool name and how long it took. "Details" (folded) shows what was
 * sent and what came back, in plain words. Only real tool events appear here, and arguments
 * that look like credentials are never shown (lib/ui/trace-label.ts).
 * Developer view (open /chat?debug=1): each card also shows the raw MCP arguments and result,
 * for the code walkthrough and for debugging. Normal users never see JSON.
 */
import { CircleCheck, CircleX, Loader2, ShieldCheck } from "lucide-react";
import type { TraceEntry } from "@/lib/ui/derive";
import {
  dishNamesFrom,
  refusalText,
  traceArguments,
  traceDetails,
  traceLabel,
} from "@/lib/ui/trace-label";
import { cn } from "@/lib/utils";

const STATE_STYLE = {
  running: { icon: Loader2, tone: "text-muted-foreground", spin: true, label: "Running" },
  ok: { icon: CircleCheck, tone: "text-success", spin: false, label: "Done" },
  error: { icon: CircleX, tone: "text-destructive", spin: false, label: "Refused" },
  blocked: { icon: ShieldCheck, tone: "text-warning", spin: false, label: "Held" },
} as const;

export function TracePanel({ entries, debug = false }: { entries: TraceEntry[]; debug?: boolean }) {
  if (entries.length === 0) {
    return (
      <p className="p-4 text-muted-foreground">
        Tool calls appear here: every search, cart change and order goes through the same MCP tools
        an outside assistant would use.
      </p>
    );
  }
  const names = dishNamesFrom(entries.map((e) => e.output));
  return (
    <ol className="flex flex-col gap-2 p-3">
      {entries.map((entry, i) => {
        const style = STATE_STYLE[entry.state];
        const Icon = style.icon;
        const label = traceLabel(entry.name, entry.input, entry.output, names);
        const sent = traceArguments(entry.input);
        const result =
          entry.state === "running" ? [] : traceDetails(entry.name, entry.output, entry.error);
        return (
          <li key={entry.id} className="rounded-lg border bg-card p-3 text-sm shadow-card">
            <div className="flex items-start gap-2">
              <span className="w-5 shrink-0 text-right text-muted-foreground">{i + 1}</span>
              <Icon
                className={cn("mt-0.5 size-4 shrink-0", style.tone, style.spin && "animate-spin")}
                aria-hidden
              />
              <span className="flex-1 font-semibold">{label.action}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 pl-11 text-xs">
              <span className={cn("font-semibold", style.tone)}>{style.label}</span>
              {entry.ms !== undefined && (
                <span className="text-muted-foreground">· {entry.ms} ms</span>
              )}
              <span className="font-mono text-muted-foreground">
                · {entry.name}
                {entry.error && ` · ${entry.error.code}`}
              </span>
            </div>
            {label.outcome && entry.state === "ok" && <p className="mt-1 pl-11">{label.outcome}</p>}
            {entry.error && (
              <p
                className={cn(
                  "mt-1.5 pl-11 font-medium",
                  entry.state === "blocked" ? "text-warning" : "text-destructive",
                )}
              >
                {refusalText(entry.error.code, entry.error.message)}
              </p>
            )}
            {entry.state !== "running" && (
              <details className="mt-2 pl-11">
                <summary className="touch-target w-fit rounded-sm font-medium text-muted-foreground select-none hover:text-foreground">
                  Details
                </summary>
                <DetailList title="Sent" lines={sent.length ? sent : ["No arguments"]} />
                {result.length > 0 && <DetailList title="Result" lines={result} />}
              </details>
            )}
            {debug && <RawData entry={entry} />}
          </li>
        );
      })}
    </ol>
  );
}

function DetailList({ title, lines }: { title: string; lines: string[] }) {
  return (
    <>
      <p className="mt-2 text-xs font-semibold text-muted-foreground uppercase">{title}</p>
      <ul className="flex flex-col gap-0.5 break-words">
        {lines.map((line, n) => (
          <li key={n}>{line}</li>
        ))}
      </ul>
    </>
  );
}

/** Developer view only: the exact arguments sent to the MCP tool and the result it returned. */
function RawData({ entry }: { entry: TraceEntry }) {
  return (
    <details className="mt-1.5 pl-11">
      <summary className="cursor-pointer font-mono text-xs text-muted-foreground uppercase select-none">
        Raw MCP data
      </summary>
      <p className="mt-1 text-xs text-muted-foreground uppercase">Arguments</p>
      <pre className="rounded-md bg-muted px-2 py-1 font-mono text-xs break-all whitespace-pre-wrap">
        {JSON.stringify(entry.input ?? {}, null, 2)}
      </pre>
      <p className="mt-1 text-xs text-muted-foreground uppercase">
        {entry.error ? "Error" : "Result"}
      </p>
      <pre className="max-h-64 overflow-y-auto rounded-md bg-muted px-2 py-1 font-mono text-xs break-all whitespace-pre-wrap">
        {JSON.stringify(entry.error ?? entry.output ?? null, null, 2)}
      </pre>
    </details>
  );
}
