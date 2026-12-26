"use client";
/**
 * One dish with its diet mark, allergens and spice, and why it is blocked if it is.
 * In the chat, safe dishes also get an "Add" button (lib/ui/cart-actions.tsx).
 */
import { Clock, Flame, Loader2, Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCartActions } from "@/lib/ui/cart-actions";
import type { Dish } from "@/lib/ui/shapes";
import { rupees } from "@/lib/ui/derive";
import { cn } from "@/lib/utils";
import { allergenName, DietMark } from "./diet-mark";

export function DishCard({ dish }: { dish: Dish }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border bg-card p-3 text-sm",
        !dish.safe_for_you && "border-dashed bg-muted/50 opacity-75",
      )}
    >
      <div className="flex items-start gap-2">
        <DietMark vegType={dish.veg_type} className="mt-0.5" />
        <span className="flex-1 font-medium leading-snug">{dish.name}</span>
        <span className="font-semibold">{rupees(dish.price)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Star className="size-3 fill-current text-amber-500" /> {dish.rating.toFixed(1)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3" /> {dish.eta_minutes} min
        </span>
        <SpiceLevel level={dish.spice_level} />
        <span className="font-mono text-[10px] opacity-70">{dish.id}</span>
      </div>
      <AllergenBadges allergens={dish.allergens} jain={dish.jain_friendly} />
      {!dish.safe_for_you && (
        <p className="text-xs font-medium text-destructive">
          Not for you: {dish.blocked_reasons.map((r) => r.message).join(" ")}
        </p>
      )}
      {dish.safe_for_you && <AddButton dish={dish} />}
    </div>
  );
}

/** Adds one of this dish to the cart directly; the server checks it like any add_to_cart. */
function AddButton({ dish }: { dish: Dish }) {
  const actions = useCartActions();
  if (!actions) return null;
  const pending = actions.pendingDishId === dish.id;
  return (
    <Button
      size="xs"
      variant="outline"
      className="mt-0.5 self-end"
      disabled={actions.disabled || pending}
      onClick={() => void actions.add(dish.id, dish.name)}
      aria-label={`Add ${dish.name} to cart`}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add
    </Button>
  );
}

export function SpiceLevel({ level }: { level: number }) {
  if (level === 0) return <span>Not spicy</span>;
  return (
    <span
      className="inline-flex items-center"
      aria-label={`Spice ${level} of 5`}
      title={`Spice ${level} of 5`}
    >
      {Array.from({ length: level }, (_, i) => (
        <Flame key={i} className="size-3 fill-primary/80 text-primary" />
      ))}
    </span>
  );
}

export function AllergenBadges({ allergens, jain }: { allergens: string[]; jain?: boolean }) {
  if (allergens.length === 0 && !jain) {
    return <span className="text-xs text-muted-foreground">No listed allergens</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {jain && (
        <Badge variant="outline" className="border-veg/40 text-veg">
          Jain
        </Badge>
      )}
      {allergens.map((a) => (
        <Badge key={a} variant="secondary" className="font-normal">
          {allergenName(a)}
        </Badge>
      ))}
    </div>
  );
}
