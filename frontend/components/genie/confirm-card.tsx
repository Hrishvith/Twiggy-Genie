"use client";
/**
 * The confirmation cards under the chat (which one, and its state: lib/ui/preview-card.ts).
 *
 * Step 1, "Confirm your order": items, total, ETA, address, a countdown to the preview's
 * expires_at, the over-budget warning just above the buttons. Step 2, only above ₹2,000:
 * a separate card, "This order is above ₹2,000. Confirm again?". The two are never combined.
 *
 * The buttons only send a chat message ("Yes, place order"); the place_order gate still checks
 * that message and the server checks the confirmation id, so typing "yes" works the same.
 * After one click the buttons stay off (no double orders from a double click). When the cart
 * changed or the preview expired, the card stays visible but switched off, with "Refresh preview".
 */
import { Clock, IndianRupee, MapPin, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/ui/derive";
import { clock, type PreviewCard, secondsLeft } from "@/lib/ui/preview-card";
import { cn } from "@/lib/utils";

export const YES_TEXT = "Yes, place order";
export const HIGH_VALUE_YES_TEXT = "Yes, confirm high-value order";
export const CHANGE_TEXT = "I want to change something in my order.";
export const REFRESH_TEXT = "Show my order preview";

/** Seconds until the preview expires, ticking once a second. */
function useSecondsLeft(expiresAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return secondsLeft(expiresAt, now);
}

export function ConfirmCard({
  card,
  busy,
  onSend,
}: {
  card: NonNullable<PreviewCard>;
  busy: boolean;
  onSend: (text: string) => void;
}) {
  const { preview, step } = card;
  const left = useSecondsLeft(preview.expires_at);
  const [sent, setSent] = useState(false);
  const status = card.status === "open" && left === 0 ? "expired" : card.status;
  const open = status === "open" && !sent && !busy;
  const answer = (text: string) => {
    setSent(true);
    onSend(text);
  };
  const twoSteps = preview.requires_high_value_confirmation;

  return (
    <section
      aria-label={step === "high_value" ? "Second confirmation" : "Order confirmation"}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-raised",
        step === "high_value" && "border-2 border-primary",
        status !== "open" && "bg-muted shadow-none",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {twoSteps && (
            <p className="text-sm font-semibold text-primary">
              Step {step === "high_value" ? 2 : 1} of 2
            </p>
          )}
          <h2 className="text-lg">
            {step === "high_value"
              ? "This order is above ₹2,000. Confirm again?"
              : "Confirm your order"}
          </h2>
          <p className="text-sm text-muted-foreground">{preview.restaurant.name}</p>
        </div>
        <Countdown status={status} left={left} />
      </div>

      {step === "confirm" ? (
        <OrderSummary card={card} />
      ) : (
        <p className="flex items-center gap-2 text-lg font-bold">
          <IndianRupee className="size-5 text-primary" aria-hidden />
          {rupees(preview.total)} for {preview.items.length}{" "}
          {preview.items.length === 1 ? "dish" : "dishes"}
        </p>
      )}

      {step === "confirm" && preview.over_profile_budget && (
        <p className="flex items-start gap-2 rounded-md bg-warning-surface px-3 py-2 text-sm font-medium text-warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          This is over your usual budget of {rupees(preview.profile_budget ?? 0)}.
        </p>
      )}
      {step === "confirm" && twoSteps && status === "open" && (
        <p className="text-sm text-muted-foreground">
          Above ₹2,000, so you will be asked to confirm a second time.
        </p>
      )}
      {status !== "open" && (
        <p className="text-sm font-medium text-warning" role="status">
          {status === "stale"
            ? "Your cart changed after this preview, so it no longer counts."
            : "This preview expired. Get a fresh one to see the current total."}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {status === "open" ? (
          <>
            <Button
              disabled={!open}
              onClick={() => answer(step === "high_value" ? HIGH_VALUE_YES_TEXT : YES_TEXT)}
            >
              {step === "high_value" ? `Yes, confirm ${rupees(preview.total)}` : YES_TEXT}
            </Button>
            <Button variant="outline" disabled={!open} onClick={() => answer(CHANGE_TEXT)}>
              Change something
            </Button>
          </>
        ) : (
          <Button disabled={sent || busy} onClick={() => answer(REFRESH_TEXT)}>
            <RefreshCw /> Refresh preview
          </Button>
        )}
      </div>
    </section>
  );
}

function OrderSummary({ card }: { card: NonNullable<PreviewCard> }) {
  const { preview } = card;
  return (
    <>
      <ul className="divide-y">
        {preview.items.map((item) => (
          <li key={item.dish_id} className="flex justify-between gap-3 py-2">
            <span>
              {item.name} <span className="text-muted-foreground">× {item.quantity}</span>
            </span>
            <span className="font-medium">{rupees(item.line_total)}</span>
          </li>
        ))}
      </ul>
      {preview.delivery_fee > 0 && (
        <p className="flex justify-between text-sm text-muted-foreground">
          <span>Delivery fee</span>
          <span>{rupees(preview.delivery_fee)}</span>
        </p>
      )}
      <p className="flex justify-between border-t pt-2 text-lg font-bold">
        <span>Total</span>
        <span>{rupees(preview.total)}</span>
      </p>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Clock className="size-4" aria-hidden /> Arrives in about {preview.eta_minutes} min
        </span>
        <span className="inline-flex items-center gap-2">
          <MapPin className="size-4" aria-hidden /> {preview.address.line}
        </span>
      </div>
    </>
  );
}

function Countdown({ status, left }: { status: string; left: number }) {
  const text =
    status === "stale" ? "Out of date" : status === "expired" ? "Expired" : `${clock(left)} left`;
  return (
    <span
      role="timer"
      aria-label={status === "open" ? `${Math.ceil(left / 60)} minutes left to confirm` : text}
      className={cn(
        "shrink-0 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
        status !== "open"
          ? "bg-muted text-muted-foreground"
          : left < 60
            ? "bg-warning-surface text-warning"
            : "bg-secondary text-secondary-foreground",
      )}
    >
      {text}
    </span>
  );
}
