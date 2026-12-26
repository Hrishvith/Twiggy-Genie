"use client";
/**
 * One dish from a tool result: cuisine tile, name, restaurant and cuisine, price, rating, ETA,
 * spice, diet mark and allergens. Safe dishes get an "Add" button (lib/ui/cart-actions.tsx);
 * unsafe ones show a disabled button and the server's reason in plain words.
 * Lists of dishes are keyed by dish id: names repeat inside one restaurant.
 */
import { Ban, Clock, Flame, Loader2, Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCartActions } from "@/lib/ui/cart-actions";
import { rupees } from "@/lib/ui/derive";
import { plainBlockReason } from "@/lib/ui/filter-summary";
import type { Dish } from "@/lib/ui/shapes";
import { cn } from "@/lib/utils";
import { CuisineTile } from "./cuisine-tile";
import { allergenName, DietMark } from "./diet-mark";

export type DishPlace = { name: string; cuisine: string };

export function DishCard({ dish, place }: { dish: Dish; place: DishPlace }) {
  const blocked = !dish.safe_for_you;
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border bg-card p-3 shadow-card",
        blocked && "border-dashed bg-muted shadow-none",
      )}
    >
      <div className="flex items-start gap-3">
        <CuisineTile cuisine={place.cuisine} />
        <div className="min-w-0 flex-1">
          <p className="flex items-start gap-2 font-semibold leading-snug">
            <DietMark vegType={dish.veg_type} className="mt-1" />
            <span className="flex-1">{dish.name}</span>
            <span>{rupees(dish.price)}</span>
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {place.name} · {place.cuisine}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Star className="size-4 fill-current text-rating" aria-hidden />
          <span className="sr-only">Rating</span> {dish.rating.toFixed(1)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-4" aria-hidden /> {dish.eta_minutes} min
        </span>
        <SpiceLevel level={dish.spice_level} />
      </div>
      <AllergenBadges allergens={dish.allergens} jain={dish.jain_friendly} />
      {blocked && (
        <p className="text-sm font-medium text-destructive">
          Not for you: {dish.blocked_reasons.map((r) => plainBlockReason(r.message)).join(" ")}
        </p>
      )}
      <AddButton dish={dish} blocked={blocked} />
    </div>
  );
}

/** Adds one of this dish directly; the server checks it like any add_to_cart. */
function AddButton({ dish, blocked }: { dish: Dish; blocked: boolean }) {
  const actions = useCartActions();
  if (!actions) return null;
  const pending = actions.pendingDishId === dish.id;
  return (
    <Button
      size="sm"
      variant={blocked ? "outline" : "default"}
      className="self-end"
      disabled={blocked || actions.disabled || pending}
      onClick={() => void actions.add(dish.id, dish.name)}
      aria-label={blocked ? `${dish.name} cannot be added` : `Add ${dish.name} to cart`}
    >
      {pending ? <Loader2 className="animate-spin" /> : blocked ? <Ban /> : <Plus />}{" "}
      {blocked ? "Blocked" : "Add"}
    </Button>
  );
}

export function SpiceLevel({ level }: { level: number }) {
  if (level === 0) return <span>Not spicy</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <Flame className="size-4 fill-primary/20 text-primary" aria-hidden />
      Spice {level}/5
    </span>
  );
}

export function AllergenBadges({ allergens, jain }: { allergens: string[]; jain?: boolean }) {
  if (allergens.length === 0 && !jain) {
    return <span className="text-sm text-muted-foreground">No listed allergens</span>;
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
          Contains {allergenName(a)}
        </Badge>
      ))}
    </div>
  );
}
