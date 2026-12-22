/**
 * The confirmation cards. The buttons only send a chat message ("Yes, place order"); the
 * place_order gate still checks that message, so typing "yes" works the same as clicking.
 */
import { Clock, IndianRupee, MapPin, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PendingConfirmation } from "@/lib/ui/derive";
import { rupees } from "@/lib/ui/derive";

export const YES_TEXT = "Yes, place order";
export const HIGH_VALUE_YES_TEXT = "Yes, confirm high-value order";
export const CHANGE_TEXT = "I want to change something in my order.";

export function ConfirmCard({
  pending,
  disabled,
  onSend,
}: {
  pending: NonNullable<PendingConfirmation>;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const { preview, kind } = pending;
  if (kind === "high_value") {
    return (
      <div className="rounded-2xl border-2 border-primary bg-accent/60 p-4 shadow-sm">
        <p className="flex items-center gap-2 font-heading text-lg font-semibold">
          <IndianRupee className="size-5 text-primary" /> Confirm a high-value order
        </p>
        <p className="mt-1 text-sm">
          This order is <strong>{rupees(preview.total)}</strong>, above ₹2,000. Please confirm once
          more to place it.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={disabled} onClick={() => onSend(HIGH_VALUE_YES_TEXT)}>
            Yes, confirm {rupees(preview.total)}
          </Button>
          <Button variant="outline" disabled={disabled} onClick={() => onSend(CHANGE_TEXT)}>
            Change something
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <p className="font-heading text-lg font-semibold">Confirm your order</p>
      <p className="text-sm text-muted-foreground">{preview.restaurant.name}</p>
      <ul className="mt-3 divide-y text-sm">
        {preview.items.map((item) => (
          <li key={item.dish_id} className="flex justify-between gap-3 py-1.5">
            <span>
              {item.name} <span className="text-muted-foreground">× {item.quantity}</span>
            </span>
            <span className="font-medium">{rupees(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between border-t pt-2 font-semibold">
        <span>Total{preview.delivery_fee ? " (incl. delivery)" : ""}</span>
        <span>{rupees(preview.total)}</span>
      </div>
      <div className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" /> Arrives in about {preview.eta_minutes} min
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5" /> {preview.address.line}
        </span>
      </div>
      {preview.over_profile_budget && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-800">
          <TriangleAlert className="size-3.5" /> Over your usual budget of{" "}
          {rupees(preview.profile_budget ?? 0)}.
        </p>
      )}
      {preview.requires_high_value_confirmation && (
        <p className="mt-1 text-xs text-muted-foreground">
          Above ₹2,000: you will be asked to confirm a second time.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={disabled} onClick={() => onSend(YES_TEXT)}>
          {YES_TEXT}
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => onSend(CHANGE_TEXT)}>
          Change something
        </Button>
      </div>
    </div>
  );
}
