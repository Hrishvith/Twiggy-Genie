"use client";
/**
 * Live order status. Listens to the API's Server-Sent Events stream for this order (one event
 * per status change) and closes when the order is delivered or cancelled. Each status reached is
 * also shown as a short chat message under the card (lib/ui/order-status.ts).
 */
import { Check, Loader2 } from "lucide-react";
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
      <div className="flex items-center gap-2 rounded-2xl border bg-card p-4 text-sm">
        <Loader2 className="size-4 animate-spin" /> Connecting to your order…
      </div>
    );
  }

  const cancelled = tracking.status === "CANCELLED";
  const canCancel = tracking.status === "PLACED" || tracking.status === "ACCEPTED";
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-heading text-lg font-semibold">
            {cancelled ? "Order cancelled" : LABELS[tracking.status]}
          </p>
          <span className="text-sm font-medium">{rupees(tracking.total)}</span>
        </div>
        {!cancelled && tracking.status !== "DELIVERED" && (
          <p className="text-sm text-muted-foreground">
            About {tracking.eta_remaining_minutes} min to go
          </p>
        )}
        {!cancelled && (
          <ol className="mt-3 flex items-center gap-1" aria-label="Order progress">
            {tracking.timeline.map((step, i) => (
              <li key={step.status} className="flex flex-1 flex-col items-center gap-1 text-center">
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full border text-[10px]",
                    step.reached ? "border-primary bg-primary text-primary-foreground" : "bg-muted",
                  )}
                >
                  {step.reached ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span
                  className={cn(
                    "text-[10px] leading-tight",
                    !step.reached && "text-muted-foreground",
                  )}
                >
                  {LABELS[step.status]}
                </span>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-mono">{orderId.slice(0, 8)}</span>
          {lost && <span>Reconnecting…</span>}
          {canCancel && (
            <Button size="sm" variant="ghost" onClick={() => onSend(`Cancel order ${orderId}`)}>
              Cancel order
            </Button>
          )}
        </div>
      </div>
      <ul className="flex flex-col gap-1.5" aria-live="polite" aria-label="Order updates">
        {statusMessages(tracking).map((m) => (
          <li
            key={m.status}
            className="w-fit max-w-[85%] rounded-2xl bg-secondary px-3 py-1.5 text-sm"
          >
            <span className="mr-2 text-xs text-muted-foreground">{clockTime(m.at)}</span>
            {m.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
