/** How one tool call looks inside the chat: results as cards, cart edits and errors as chips. */
import { Loader2, ShieldCheck, ShoppingBag, TriangleAlert } from "lucide-react";
import { MenuPreview, SearchResults } from "@/components/food/results";
import type { TraceEntry } from "@/lib/ui/derive";
import { rupees } from "@/lib/ui/derive";
import type { Cart, MenuResult, Placed, SearchResult } from "@/lib/ui/shapes";
import { OrderTracker } from "./order-tracker";

const RUNNING_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading the menu",
  add_to_cart: "Adding to cart",
  update_cart_item: "Updating cart",
  clear_cart: "Clearing cart",
  view_cart: "Checking cart",
  preview_order: "Preparing your order summary",
  place_order: "Placing order",
  track_order: "Checking order status",
  cancel_order: "Cancelling order",
  get_usual_order: "Looking up your usual",
};

export function ToolResult({
  entry,
  onSend,
}: {
  entry: TraceEntry;
  onSend: (text: string) => void;
}) {
  if (entry.state === "running") {
    return (
      <Chip>
        <Loader2 className="size-3.5 animate-spin" /> {RUNNING_LABELS[entry.name] ?? entry.name}…
      </Chip>
    );
  }
  if (entry.state === "blocked") {
    return (
      <Chip className="border-warning/30 bg-warning-surface text-warning">
        <ShieldCheck className="size-3.5" /> Order held: Genie waits for your yes.
      </Chip>
    );
  }
  if (entry.state === "error") {
    if (entry.error?.code === "HIGH_VALUE_CONFIRMATION_REQUIRED") return null; // its own card
    return (
      <Chip className="border-destructive/30 bg-destructive/5 text-destructive">
        <TriangleAlert className="size-3.5" /> {entry.error?.message ?? "That did not work."}
      </Chip>
    );
  }

  const output = entry.output as Record<string, unknown>;
  switch (entry.name) {
    case "search_restaurants":
      return <SearchResults result={output as SearchResult} />;
    case "get_menu":
      return <MenuPreview result={output as MenuResult} />;
    case "add_to_cart":
    case "update_cart_item":
    case "clear_cart": {
      const cart = output.cart as Cart;
      const count = cart.items.reduce((n, i) => n + i.quantity, 0);
      return (
        <Chip>
          <ShoppingBag className="size-3.5" />
          {count === 0
            ? "Cart is empty"
            : `Cart: ${count} item${count > 1 ? "s" : ""} · ${rupees(cart.total)}`}
        </Chip>
      );
    }
    case "place_order":
    case "track_order":
      return <OrderTracker orderId={(output as Placed).order_id} onSend={onSend} />;
    default:
      return null; // view_cart, preview_order, cancel_order: shown in the reply text and panels
  }
}

function Chip({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`inline-flex w-fit items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium ${className}`}
    >
      {children}
    </div>
  );
}
