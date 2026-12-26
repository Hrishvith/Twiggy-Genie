/**
 * A coloured square with a cuisine icon. The dataset has no photos, and a stock photo would
 * suggest it is the real dish, so every dish and restaurant gets the tile of its cuisine.
 * The cuisine always comes from the API's cuisine field, never from the restaurant name
 * (names do not match the food: "Dosa Junction 7" serves desserts).
 */
import {
  CookingPot,
  Fish,
  Flame,
  IceCreamCone,
  type LucideIcon,
  Salad,
  Sandwich,
  Soup,
  UtensilsCrossed,
  Wheat,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TILES: Record<string, { icon: LucideIcon; className: string }> = {
  "South Indian": { icon: Soup, className: "bg-success-surface text-success" },
  "North Indian": { icon: Wheat, className: "bg-warning-surface text-warning" },
  Biryani: { icon: CookingPot, className: "bg-accent text-accent-foreground" },
  Chinese: { icon: Flame, className: "bg-danger-surface text-destructive" },
  "Street Food": { icon: Sandwich, className: "bg-secondary text-secondary-foreground" },
  Healthy: { icon: Salad, className: "bg-success-surface text-success" },
  Desserts: { icon: IceCreamCone, className: "bg-secondary text-secondary-foreground" },
  Seafood: { icon: Fish, className: "bg-muted text-foreground" },
};
const FALLBACK = { icon: UtensilsCrossed, className: "bg-muted text-muted-foreground" };

export function CuisineTile({ cuisine, size = "md" }: { cuisine: string; size?: "sm" | "md" }) {
  const tile = TILES[cuisine] ?? FALLBACK;
  const Icon = tile.icon;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        size === "md" ? "size-10" : "size-8",
        tile.className,
      )}
    >
      <Icon className={size === "md" ? "size-5" : "size-4"} />
    </span>
  );
}
