"use client";
/**
 * The group-order page a friend opens from the host's link. No account: the friend types a name
 * and adds dishes. The list shows only dishes that are safe for the HOST (the server decides,
 * services/group.ts), and the server checks every addition again. Friends cannot remove anything,
 * preview or place the order: the host does that with Genie. The page refreshes every 5 seconds
 * so everyone sees what the others added.
 */
import { Loader2, Plus, ShoppingBag, Users } from "lucide-react";
import { use, useCallback, useEffect, useState } from "react";
import { AllergenBadges, SpiceLevel } from "@/components/food/dish-card";
import { DietMark } from "@/components/food/diet-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/ui/api-client";
import { rupees } from "@/lib/ui/derive";
import { PageLoading } from "@/components/page-states";
import type { Dish } from "@/lib/ui/shapes";

type GroupView = {
  host_name: string;
  restaurant: { id: string; name: string; cuisine: string; accepting_orders: boolean };
  dishes: Dish[];
  cart: {
    items: {
      dish_id: string;
      name: string;
      quantity: number;
      line_total: number;
      added_by: string[];
    }[];
    total: number;
  };
};

const REFRESH_MS = 5000;
const NAME_KEY = "genie-group-name";

export default function GroupPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const path = `/group/${encodeURIComponent(code)}`;
  const [view, setView] = useState<GroupView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  // The saved name. Safe to read here: the name box only appears once the group has loaded in
  // the browser, so the server render (a spinner) never shows it.
  const [name, setName] = useState(() =>
    typeof window === "undefined" ? "" : (localStorage.getItem(NAME_KEY) ?? ""),
  );
  const [adding, setAdding] = useState<string | null>(null);

  const load = useCallback(() => {
    api<GroupView>(path).then(
      (next) => {
        setView(next);
        setClosed(false);
      },
      (error: unknown) => {
        if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
          setClosed(true);
        }
      },
    );
  }, [path]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function add(dishId: string) {
    if (!name.trim()) {
      setProblem("Type your name first, so the host knows who added what.");
      return;
    }
    setAdding(dishId);
    setProblem(null);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
      setView(
        await api<GroupView>(`${path}/items`, {
          method: "POST",
          body: { name: name.trim(), dish_id: dishId, quantity: 1 },
        }),
      );
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "Could not add it. Try again.");
    } finally {
      setAdding(null);
    }
  }

  if (closed) {
    return (
      <Centered>
        <Users className="size-8 text-primary" aria-hidden />
        <p className="font-heading text-xl font-semibold">This group order is closed</p>
        <p className="text-sm text-muted-foreground">
          The host has ordered already, emptied the cart or made a new link. Ask them for the latest
          link.
        </p>
      </Centered>
    );
  }
  if (!view) {
    return <PageLoading label="Opening the group order…" />;
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 lg:grid lg:grid-cols-[1fr_20rem]">
      <header className="lg:col-span-2">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          Group order · Genie by Twiggy
        </p>
        <h1 className="font-heading text-2xl font-semibold">
          Join {view.host_name}&apos;s order from {view.restaurant.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {view.restaurant.cuisine}. You see only dishes that fit {view.host_name}&apos;s diet and
          allergies. {view.host_name} checks the order and places it.
        </p>
        <div className="mt-3 flex max-w-xs flex-col gap-1.5">
          <Label htmlFor="name">Your name</Label>
          <Input
            id="name"
            value={name}
            maxLength={24}
            placeholder="e.g. Priya"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {problem && (
          <p role="alert" className="mt-2 rounded-md bg-danger-surface px-3 py-2 text-destructive">
            {problem}
          </p>
        )}
      </header>

      <ul className="grid gap-2 sm:grid-cols-2">
        {view.dishes.map((dish) => (
          <li key={dish.id} className="flex flex-col gap-1.5 rounded-xl border bg-card p-3 text-sm">
            <div className="flex items-start gap-2">
              <DietMark vegType={dish.veg_type} className="mt-0.5" />
              <span className="flex-1 font-medium leading-snug">{dish.name}</span>
              <span className="font-semibold">{rupees(dish.price)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <SpiceLevel level={dish.spice_level} />
              <AllergenBadges allergens={dish.allergens} />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="self-end"
              disabled={adding !== null || !view.restaurant.accepting_orders}
              onClick={() => void add(dish.id)}
            >
              {adding === dish.id ? <Loader2 className="animate-spin" /> : <Plus />} Add
            </Button>
          </li>
        ))}
      </ul>

      <aside className="flex h-fit flex-col gap-2 rounded-2xl border bg-secondary/30 p-3 text-sm">
        <p className="flex items-center gap-1.5 font-heading font-semibold">
          <ShoppingBag className="size-4" /> The cart so far
        </p>
        <ul className="flex flex-col gap-1.5">
          {view.cart.items.map((item) => (
            <li key={item.dish_id} className="flex justify-between gap-2">
              <span>
                {item.name} × {item.quantity}
                <span className="block text-xs text-muted-foreground">
                  {item.added_by.length ? `added by ${item.added_by.join(", ")}` : view.host_name}
                </span>
              </span>
              <span>{rupees(item.line_total)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t pt-2 font-semibold">
          <span>Total</span>
          <span>{rupees(view.cart.total)}</span>
        </p>
      </aside>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh max-w-sm flex-col items-center justify-center gap-2 p-6 text-center">
      {children}
    </div>
  );
}
