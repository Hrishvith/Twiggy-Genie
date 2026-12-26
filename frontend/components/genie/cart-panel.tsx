"use client";
/**
 * The live cart: refreshed from the API on load, then from every cart tool result in the chat.
 * The host can share it as a group order (link for friends, services/group.ts on the API).
 */
import {
  Check,
  Clock,
  Copy,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/ui/api-client";
import { AllergenBadges, SpiceLevel } from "@/components/food/dish-card";
import { DietMark } from "@/components/food/diet-mark";
import { rupees } from "@/lib/ui/derive";
import { useCartActions } from "@/lib/ui/cart-actions";
import type { Cart, CartItem } from "@/lib/ui/shapes";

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
                {item.added_by.length > 0 && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    added by {item.added_by.join(", ")}
                  </span>
                )}
              </span>
              <span className="font-semibold">{rupees(item.line_total)}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <SpiceLevel level={item.spice_level} />
              <AllergenBadges allergens={item.allergens} />
              <QuantityControls item={item} />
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
      <ShareCart shared={cart.shared} />
    </div>
  );
}

/** −, + and remove for one cart line. Removing is quantity 0, like update_cart_item. */
function QuantityControls({ item }: { item: CartItem }) {
  const actions = useCartActions();
  if (!actions) return null;
  const off = actions.disabled || actions.pendingDishId === item.dish_id;
  const set = (quantity: number) => void actions.setQuantity(item.dish_id, quantity);
  return (
    <span className="ml-auto inline-flex items-center gap-1">
      <Button
        size="icon-xs"
        variant="outline"
        disabled={off}
        onClick={() => set(item.quantity - 1)}
        aria-label={`One less ${item.name}`}
      >
        <Minus />
      </Button>
      <span className="w-5 text-center font-semibold text-foreground">{item.quantity}</span>
      <Button
        size="icon-xs"
        variant="outline"
        disabled={off || item.quantity >= 20}
        onClick={() => set(item.quantity + 1)}
        aria-label={`One more ${item.name}`}
      >
        <Plus />
      </Button>
      <Button
        size="icon-xs"
        variant="ghost"
        disabled={off}
        onClick={() => set(0)}
        aria-label={`Remove ${item.name}`}
      >
        <Trash2 />
      </Button>
    </span>
  );
}

/** Opens a group-order link. Sharing again makes a new link; the old one stops working. */
function ShareCart({ shared }: { shared: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function share() {
    setProblem(null);
    try {
      const { code } = await api<{ code: string }>("/cart/share", { method: "POST" });
      setLink(`${window.location.origin}/group/${code}`);
      setCopied(false);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "Could not share the cart.");
    }
  }

  async function stop() {
    await api("/cart/share", { method: "DELETE" }).catch(() => undefined);
    setLink(null);
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-3 text-xs">
      {link ? (
        <>
          <p className="text-muted-foreground">
            Send this link. Friends add dishes that fit your diet and allergies; you place the
            order.
          </p>
          <div className="flex items-center gap-1">
            <code className="flex-1 truncate rounded bg-muted px-2 py-1">{link}</code>
            <Button
              size="icon"
              variant="outline"
              aria-label="Copy link"
              onClick={() => {
                void navigator.clipboard.writeText(link).then(() => setCopied(true));
              }}
            >
              {copied ? <Check /> : <Copy />}
            </Button>
          </div>
          <Button size="sm" variant="ghost" onClick={() => void stop()}>
            Stop sharing
          </Button>
        </>
      ) : (
        <Button size="sm" variant="outline" onClick={() => void share()}>
          <Users /> {shared ? "New group order link" : "Order with friends"}
        </Button>
      )}
      {problem && <p className="text-destructive">{problem}</p>}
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
