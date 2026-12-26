"use client";
/**
 * Live order status: the five steps, time left, and Cancel only while the order is PLACED or
 * ACCEPTED (the server's rule). Listens to the API's Server-Sent Events stream for this order (one event
 * per status change) and closes when the order is delivered or cancelled. Each status reached is
 * also shown as a short chat message under the card (lib/ui/order-status.ts).
 */
import { Check, Loader2, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/ui/derive";
import { clockTime, statusMessages } from "@/lib/ui/order-status";
import type { Tracking } from "@/lib/ui/shapes";
import { cn } from "@/lib/utils";

const LABELS: Record<string, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function OrderTracker({
  orderId,
  onSend,
}: {
  orderId: string;
  onSend: (text: string) => void;
}) {
  const [tracking, setTracking] = useState<Tracking | null>(null);
  const [lost, setLost] = useState(false);
  // One click only: the button stays off until the cancel reply arrives.
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    const source = new EventSource(`/api/orders/${orderId}/stream`);
    source.addEventListener("status", (event) => {
      const next = JSON.parse((event as MessageEvent<string>).data) as Tracking;
      setTracking(next);
      setLost(false);
      if (next.status === "DELIVERED" || next.status === "CANCELLED") source.close();
    });
    // EventSource reconnects by itself; just say so meanwhile.
    source.onerror = () => setLost(true);
    return () => source.close();
  }, [orderId]);

  if (!tracking) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border bg-card p-4" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Connecting to your order…
      </div>
    );
  }

  const cancelled = tracking.status === "CANCELLED";
  const delivered = tracking.status === "DELIVERED";
  // The server allows cancelling only in these two states; the button follows the same rule.
  const canCancel = tracking.status === "PLACED" || tracking.status === "ACCEPTED";
  return (
    <div className="flex flex-col gap-2">
      <section
        aria-label="Order status"
        className={cn(
          "flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-raised",
          cancelled && "bg-muted shadow-none",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              className={cn(
                "text-lg",
                delivered && "text-success",
                cancelled && "text-destructive",
              )}
            >
              {cancelled ? "Order cancelled" : LABELS[tracking.status]}
            </h2>
            {!cancelled && !delivered && (
              <p className="text-muted-foreground">
                About {tracking.eta_remaining_minutes} min to go
              </p>
            )}
          </div>
          <span className="font-bold">{rupees(tracking.total)}</span>
        </div>
        {!cancelled && (
          <ol className="grid grid-cols-5 gap-1" aria-label="Order progress">
            {tracking.timeline.map((step, i) => (
              <li
                key={step.status}
                className="flex flex-col items-center gap-1 text-center"
                aria-current={step.status === tracking.status ? "step" : undefined}
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border text-sm font-semibold",
                    step.reached
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {step.reached ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                <span
                  className={cn(
                    "text-xs leading-tight sm:text-sm",
                    step.reached ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {LABELS[step.status]}
                </span>
              </li>
            ))}
          </ol>
        )}
        {lost && (
          <p
            className="flex items-center gap-2 rounded-md bg-warning-surface px-3 py-2 text-sm text-warning"
            role="status"
          >
            <WifiOff className="size-4 shrink-0" aria-hidden /> Live updates paused. Reconnecting…
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">
            Order <span className="font-mono">{orderId.slice(0, 8)}</span>
          </span>
          {canCancel && (
            <Button
              size="sm"
              variant="destructive"
              disabled={cancelling}
              onClick={() => {
                setCancelling(true);
                onSend(`Cancel order ${orderId}`);
              }}
            >
              {cancelling ? "Cancelling…" : "Cancel order"}
            </Button>
          )}
        </div>
      </section>
      <ul className="flex flex-col gap-2" aria-live="polite" aria-label="Order updates">
        {statusMessages(tracking).map((m) => (
          <li
            key={m.status}
            className="w-fit max-w-[85%] rounded-xl bg-secondary px-3 py-2 text-sm"
          >
            <span className="mr-2 text-muted-foreground">{clockTime(m.at)}</span>
            {m.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
