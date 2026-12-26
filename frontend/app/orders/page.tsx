"use client";
/**
 * Order history: the user's last 20 orders (GET /api/orders), newest first, with status, dishes,
 * total, address and time. Restaurant names come from each restaurant's menu endpoint (the order
 * itself stores only the restaurant id). Live tracking and cancelling stay in the chat.
 */
import { MapPin, ReceiptText, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/genie/app-header";
import { PageError, PageLoading } from "@/components/page-states";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/ui/api-client";
import { rupees } from "@/lib/ui/derive";
import { STATUS_LABELS } from "@/lib/ui/order-status";
import type { Tracking } from "@/lib/ui/shapes";
import { cn } from "@/lib/utils";

type Loaded = { orders: Tracking[]; names: Record<string, string> };

async function loadOrders(): Promise<Loaded> {
  const { orders } = await api<{ orders: Tracking[] }>("/orders");
  const ids = [...new Set(orders.map((o) => o.restaurant_id))];
  const names: Record<string, string> = {};
  await Promise.all(
    ids.map((id) =>
      api<{ restaurant: { name: string } }>(`/restaurants/${id}/menu`).then(
        (menu) => (names[id] = menu.restaurant.name),
        () => undefined, // the name is a nicety: fall back to the id
      ),
    ),
  );
  return { orders, names };
}

export default function OrdersPage() {
  const router = useRouter();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    loadOrders().then(
      (loaded) => live && setData(loaded),
      (error: unknown) => {
        if (!live) return;
        if (error instanceof ApiError && error.status === 401) router.replace("/login?expired=1");
        else setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [router, attempt]);

  return (
    <div className="min-h-dvh">
      <AppHeader>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/chat">Chat</Link>
        </Button>
        <Button variant="ghost" size="icon" asChild aria-label="Profile">
          <Link href="/profile">
            <UserRound />
          </Link>
        </Button>
      </AppHeader>
      {failed ? (
        <PageError
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !data ? (
        <PageLoading label="Loading your orders…" />
      ) : (
        <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
          <h1 className="text-3xl">Your orders</h1>
          {data.orders.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center">
              <ReceiptText className="size-8 text-primary" aria-hidden />
              <h2 className="text-xl">No orders yet</h2>
              <p className="text-muted-foreground">Orders you place with Genie show up here.</p>
              <Button asChild>
                <Link href="/chat">Order with Genie</Link>
              </Button>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.orders.map((order) => (
                <li key={order.order_id}>
                  <OrderRow
                    order={order}
                    name={data.names[order.restaurant_id] ?? order.restaurant_id}
                  />
                </li>
              ))}
            </ul>
          )}
        </main>
      )}
    </div>
  );
}

const ACTIVE = new Set(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]);

function OrderRow({ order, name }: { order: Tracking; name: string }) {
  const active = ACTIVE.has(order.status);
  const when = new Date(order.placed_at).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  return (
    <article
      aria-label={`${name}, ${STATUS_LABELS[order.status]}`}
      className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg">{name}</h2>
          <p className="text-sm text-muted-foreground">
            {when} · Order <span className="font-mono">{order.order_id.slice(0, 8)}</span>
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-sm font-semibold",
            order.status === "DELIVERED" && "bg-success-surface text-success",
            order.status === "CANCELLED" && "bg-danger-surface text-destructive",
            active && "bg-secondary text-secondary-foreground",
          )}
        >
          {STATUS_LABELS[order.status]}
          {active && ` · ${order.eta_remaining_minutes} min`}
        </span>
      </div>
      <ul className="flex flex-col gap-1">
        {order.items.map((item) => (
          <li key={item.dish_id} className="flex justify-between gap-2">
            <span>
              {item.name} × {item.quantity}
            </span>
            <span className="text-muted-foreground">{rupees(item.unit_price * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-4" aria-hidden /> {order.address.line}
        </span>
        <span className="font-bold">{rupees(order.total)}</span>
      </div>
    </article>
  );
}
