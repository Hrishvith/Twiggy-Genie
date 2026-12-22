/** The live cart: refreshed from the API on load, then from every cart tool result in the chat. */
import { Clock, ShoppingBag, TriangleAlert } from "lucide-react";
import { AllergenBadges, SpiceLevel } from "@/components/food/dish-card";
import { DietMark } from "@/components/food/diet-mark";
import { rupees } from "@/lib/ui/derive";
import type { Cart } from "@/lib/ui/shapes";

export function CartPanel({ cart }: { cart: Cart | undefined }) {
  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
        <ShoppingBag className="size-8 text-primary/60" />
        Your cart is empty. Tell Genie what you feel like eating.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 p-3">
      {cart.restaurant && (
        <div>
          <p className="font-heading text-base font-semibold">{cart.restaurant.name}</p>
          <p className="text-xs text-muted-foreground">{cart.restaurant.cuisine}</p>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {cart.items.map((item) => (
          <li key={item.dish_id} className="rounded-xl border bg-card p-2.5 text-sm">
            <div className="flex items-start gap-2">
              <DietMark vegType={item.veg_type} className="mt-0.5" />
              <span className="flex-1 font-medium leading-snug">
                {item.name} <span className="text-muted-foreground">× {item.quantity}</span>
              </span>
              <span className="font-semibold">{rupees(item.line_total)}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <SpiceLevel level={item.spice_level} />
              <AllergenBadges allergens={item.allergens} />
            </div>
            {!item.safe_for_you && (
              <p className="mt-1 text-xs font-medium text-destructive">
                {item.blocked_reasons.map((r) => r.message).join(" ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-1 border-t pt-2 text-sm">
        <Row label="Items" value={rupees(cart.subtotal)} />
        <Row label="Delivery" value={cart.delivery_fee ? rupees(cart.delivery_fee) : "Free"} />
        <Row label="Total" value={rupees(cart.total)} strong />
      </dl>
      {cart.eta_minutes !== null && (
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3.5" /> About {cart.eta_minutes} min
        </p>
      )}
      {cart.warnings.map((w) => (
        <p key={w} className="flex gap-1.5 text-xs text-amber-800">
          <TriangleAlert className="size-3.5 shrink-0" /> {w}
        </p>
      ))}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between ${strong ? "text-base font-semibold" : "text-muted-foreground"}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
