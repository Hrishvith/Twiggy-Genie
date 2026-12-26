/**
 * A refusal or failure in plain words, with buttons for the safe next step
 * (lib/ui/error-help.ts). A button only sends a chat message, like typing it would.
 */
import { CircleX, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ErrorHelp, NextStep } from "@/lib/ui/error-help";
import { cn } from "@/lib/utils";

export function ErrorNotice({
  help,
  busy,
  onStep,
}: {
  help: ErrorHelp;
  busy: boolean;
  onStep: (step: NextStep) => void;
}) {
  const Icon = help.tone === "danger" ? CircleX : TriangleAlert;
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-3",
        help.tone === "danger"
          ? "border-destructive/30 bg-danger-surface"
          : "border-warning/30 bg-warning-surface",
      )}
    >
      <p
        className={cn(
          "flex items-center gap-2 font-semibold",
          help.tone === "danger" ? "text-destructive" : "text-warning",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden /> {help.title}
      </p>
      <p className="text-sm text-foreground">{help.text}</p>
      {help.steps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {help.steps.map((step, i) => (
            <Button
              key={step.label}
              size="sm"
              variant={i === 0 ? "default" : "outline"}
              disabled={busy}
              onClick={() => onStep(step)}
            >
              {step.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
