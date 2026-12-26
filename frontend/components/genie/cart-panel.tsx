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
import { CuisineTile } from "@/components/food/cuisine-tile";
import { DietMark } from "@/components/food/diet-mark";
import { plainBlockReason } from "@/lib/ui/filter-summary";
import { rupees } from "@/lib/ui/derive";
import { useCartActions } from "@/lib/ui/cart-actions";
import type { Cart, CartItem } from "@/lib/ui/shapes";

export function CartPanel({ cart }: { cart: Cart | undefined }) {
  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-8 text-center">
        <ShoppingBag className="size-8 text-primary" aria-hidden />
        <p className="font-semibold">Your cart is empty</p>
        <p className="text-sm text-muted-foreground">
          Ask Genie, or tap Add on any dish it shows you.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4">
      {cart.restaurant && (
        <div className="flex items-center gap-3">
          <CuisineTile cuisine={cart.restaurant.cuisine} />
          <div className="min-w-0">
            <h3 className="truncate text-base">{cart.restaurant.name}</h3>
            <p className="text-sm text-muted-foreground">{cart.restaurant.cuisine}</p>
          </div>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {cart.items.map((item) => (
          <li key={item.dish_id} className="rounded-lg border bg-card p-3 shadow-card">
            <div className="flex items-start gap-2">
              <DietMark vegType={item.veg_type} className="mt-1" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{item.name}</p>
                <p className="text-sm text-muted-foreground">
                  {rupees(item.unit_price)} each
                  {item.added_by.length > 0 && ` · added by ${item.added_by.join(", ")}`}
                </p>
              </div>
              <span className="font-semibold">{rupees(item.line_total)}</span>
            </div>
            {!item.safe_for_you && (
              <p className="mt-2 text-sm font-medium text-destructive">
                {item.blocked_reasons.map((r) => plainBlockReason(r.message)).join(" ")}
              </p>
            )}
            <QuantityControls item={item} />
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-1 border-t pt-3">
        <Row label="Subtotal" value={rupees(cart.subtotal)} />
        {cart.delivery_fee > 0 && <Row label="Delivery fee" value={rupees(cart.delivery_fee)} />}
        <Row label="Total" value={rupees(cart.total)} strong />
      </dl>
      {cart.eta_minutes !== null && (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="size-4" aria-hidden /> Arrives in about {cart.eta_minutes} min
        </p>
      )}
      {cart.warnings.map((w) => (
        <p
          key={w}
          className="flex gap-2 rounded-md bg-warning-surface px-3 py-2 text-sm text-warning"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {w}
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
    <div className="mt-2 flex items-center justify-end gap-2">
      <Button
        size="icon-sm"
        variant="outline"
        disabled={off}
        onClick={() => set(item.quantity - 1)}
        aria-label={`One less ${item.name}`}
      >
        <Minus />
      </Button>
      <span className="w-6 text-center font-semibold" aria-label={`Quantity ${item.quantity}`}>
        {item.quantity}
      </span>
      <Button
        size="icon-sm"
        variant="outline"
        disabled={off || item.quantity >= 20}
        onClick={() => set(item.quantity + 1)}
        aria-label={`One more ${item.name}`}
      >
        <Plus />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={off}
        onClick={() => set(0)}
        aria-label={`Remove ${item.name}`}
      >
        <Trash2 />
      </Button>
    </div>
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
    <div className="flex flex-col gap-2 border-t pt-3 text-sm">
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
      className={`flex justify-between ${strong ? "text-lg font-bold" : "text-muted-foreground"}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
