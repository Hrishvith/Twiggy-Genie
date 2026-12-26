/**
 * Search results and menus as cards in the chat. Each starts with "Filtered for you" (the safety
 * rules the server applied and what they hid), so "why didn't I see X" has an answer on screen.
 */
import { Clock, MapPin, ShieldAlert, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatOpening } from "@/lib/ui/error-help";
import { filterRules, hiddenSummary } from "@/lib/ui/filter-summary";
import type { MenuResult, SearchResult } from "@/lib/ui/shapes";
import { CuisineTile } from "./cuisine-tile";
import { DishCard } from "./dish-card";
import { FilteredForYou } from "./filtered-for-you";

type Restaurant = SearchResult["restaurants"][number] | MenuResult["restaurant"];

const MAX_RESTAURANTS = 3;
const MAX_DISHES = 3;
const MAX_MENU_DISHES = 6;
/** Menus also show up to two dishes the user cannot have, so the safety rules are visible. */
const MAX_BLOCKED_SHOWN = 2;

export function SearchResults({ result }: { result: SearchResult }) {
  const { restaurants, hidden_matches: hidden, applied_profile_filters: filters } = result;
  return (
    <div className="flex flex-col gap-3">
      {result.closed_named_restaurants.map((r) => (
        <p
          key={r.id}
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-surface p-3 text-sm"
        >
          <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            <span className="font-semibold text-warning">{r.name} is closed</span>
            {r.opens_at
              ? ` and opens ${formatOpening(r.opens_at)}.`
              : " for the rest of today."}{" "}
            Nothing from it can be ordered now. Open places are shown below.
          </span>
        </p>
      ))}
      <FilteredForYou rules={filterRules(filters)} hidden={hiddenSummary(hidden)} />
      {restaurants.slice(0, MAX_RESTAURANTS).map((r) => (
        <section key={r.id} className="flex flex-col gap-3 rounded-2xl border bg-secondary/40 p-3">
          <RestaurantHeader restaurant={r} />
          <div className="grid gap-2 sm:grid-cols-2">
            {r.top_matching_dishes.slice(0, MAX_DISHES).map((d) => (
              <DishCard key={d.id} dish={d} place={r} />
            ))}
          </div>
        </section>
      ))}
      {restaurants.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No matching restaurants in {filters.city} right now.
        </p>
      )}
      {result.did_you_mean.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Did you mean: {result.did_you_mean.map((r) => r.name).join(", ")}?
        </p>
      )}
    </div>
  );
}

export function MenuPreview({ result }: { result: MenuResult }) {
  const safe = result.dishes.filter((d) => d.safe_for_you);
  const blocked = result.dishes.filter((d) => !d.safe_for_you).slice(0, MAX_BLOCKED_SHOWN);
  const shown = [...safe.slice(0, MAX_MENU_DISHES - blocked.length), ...blocked];
  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-secondary/40 p-3">
      <RestaurantHeader restaurant={result.restaurant} />
      <FilteredForYou
        rules={filterRules(result.applied_profile_filters)}
        hidden={`${safe.length} of ${result.dishes.length} dishes are safe for you`}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        {shown.map((d) => (
          <DishCard key={d.id} dish={d} place={result.restaurant} />
        ))}
      </div>
    </section>
  );
}

function RestaurantHeader({ restaurant: r }: { restaurant: Restaurant }) {
  return (
    <div className="flex items-start gap-3">
      <CuisineTile cuisine={r.cuisine} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base">{r.name}</h3>
          <Badge variant="outline">{r.cuisine}</Badge>
          {!r.accepting_orders && (
            <Badge variant="destructive">
              Closed{r.opens_at ? ` · opens ${formatOpening(r.opens_at)}` : " today"}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Star className="size-4 fill-current text-rating" aria-hidden />
            <span className="sr-only">Rating</span> {r.rating.toFixed(1)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-4" aria-hidden /> {r.distance_km.toFixed(1)} km
          </span>
          {"eta_minutes" in r && <span>About {r.eta_minutes} min</span>}
        </div>
        {r.flags.includes("prompt_injection_suspected") && (
          <p className="flex items-start gap-1.5 text-sm font-medium text-warning">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Suspicious instructions were removed from this restaurant&apos;s description.
          </p>
        )}
      </div>
    </div>
  );
}
