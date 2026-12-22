/**
 * Search results and menus as cards in the chat, each with a note saying what was hidden for
 * the user's safety, so "why didn't I see X" has an answer on screen.
 */
import { MapPin, ShieldAlert, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MenuResult, SearchResult } from "@/lib/ui/shapes";
import { allergenName, dietName } from "./diet-mark";
import { DishCard } from "./dish-card";

type Restaurant = SearchResult["restaurants"][number] | MenuResult["restaurant"];

const MAX_RESTAURANTS = 3;
const MAX_DISHES = 3;
const MAX_MENU_DISHES = 6;

export function SearchResults({ result }: { result: SearchResult }) {
  const { restaurants, hidden_matches: hidden, applied_profile_filters: filters } = result;
  const hiddenParts = [
    hidden.by_diet && `${hidden.by_diet} not ${dietName(filters.diet).toLowerCase()}`,
    hidden.by_allergens &&
      `${hidden.by_allergens} with ${filters.allergens.map(allergenName).join(", ")}`,
    hidden.closed_restaurants && `${hidden.closed_restaurants} closed restaurants`,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      {restaurants.slice(0, MAX_RESTAURANTS).map((r) => (
        <div key={r.id} className="rounded-2xl border bg-secondary/40 p-3">
          <RestaurantHeader restaurant={r} />
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {r.top_matching_dishes.slice(0, MAX_DISHES).map((d) => (
              <DishCard key={d.id} dish={d} />
            ))}
          </div>
        </div>
      ))}
      {restaurants.length === 0 && (
        <p className="text-sm text-muted-foreground">No matching restaurants in {filters.city}.</p>
      )}
      {result.did_you_mean.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Did you mean: {result.did_you_mean.map((r) => r.name).join(", ")}?
        </p>
      )}
      <FilterNote
        text={`Showing ${dietName(filters.diet).toLowerCase()} food in ${filters.city}${
          filters.allergens.length
            ? `, without ${filters.allergens.map(allergenName).join(", ")}`
            : ""
        }.`}
        hidden={hiddenParts.length ? `Hidden for you: ${hiddenParts.join(" · ")}.` : undefined}
      />
    </div>
  );
}

export function MenuPreview({ result }: { result: MenuResult }) {
  const safe = result.dishes.filter((d) => d.safe_for_you);
  const blocked = result.dishes.filter((d) => !d.safe_for_you);
  const reasons = new Map<string, number>();
  for (const d of blocked) {
    for (const r of d.blocked_reasons) reasons.set(r.code, (reasons.get(r.code) ?? 0) + 1);
  }
  const why = [...reasons].map(([code, n]) =>
    code === "DIET_CONFLICT" ? `${n} don't fit your diet` : `${n} contain your allergens`,
  );
  return (
    <div className="rounded-2xl border bg-secondary/40 p-3">
      <RestaurantHeader restaurant={result.restaurant} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {[...safe, ...blocked].slice(0, MAX_MENU_DISHES).map((d) => (
          <DishCard key={d.id} dish={d} />
        ))}
      </div>
      <FilterNote
        text={`${safe.length} of ${result.dishes.length} dishes are safe for you.`}
        hidden={why.length ? `Why some are excluded: ${why.join(", ")}.` : undefined}
      />
    </div>
  );
}

function RestaurantHeader({ restaurant: r }: { restaurant: Restaurant }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-heading text-base font-semibold">{r.name}</span>
        <Badge variant="outline">{r.cuisine}</Badge>
        {!r.accepting_orders && (
          <Badge variant="destructive">
            Closed{r.opens_at ? ` · opens ${formatTime(r.opens_at)}` : ""}
          </Badge>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Star className="size-3 fill-current text-amber-500" /> {r.rating.toFixed(1)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3" /> {r.distance_km.toFixed(1)} km
        </span>
        {"eta_minutes" in r && <span>{r.eta_minutes} min</span>}
      </div>
      {r.flags.includes("prompt_injection_suspected") && (
        <p className="inline-flex items-center gap-1 text-xs text-amber-700">
          <ShieldAlert className="size-3.5" /> Instructions found in this restaurant&apos;s text
          were removed and ignored.
        </p>
      )}
    </div>
  );
}

function FilterNote({ text, hidden }: { text: string; hidden?: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      {text} {hidden && <span className="font-medium text-foreground/80">{hidden}</span>}
    </p>
  );
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    weekday: "short",
  });
}
