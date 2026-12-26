/**
 * Turns database rows into the snake_case objects that REST and MCP return. Only cleaned
 * restaurant text ever leaves through here: description_raw is never sent.
 */
import { availability, checkDish, distanceKm, etaMinutes, type LatLng } from "@twiggy/core";
import type { dishes, restaurants } from "../db/schema";
import type { Ctx } from "./context";
import type { Eater } from "./eater";

export type RestaurantRow = typeof restaurants.$inferSelect;
export type DishRow = typeof dishes.$inferSelect;

export function presentRestaurant(ctx: Ctx, restaurant: RestaurantRow, deliverTo: LatLng) {
  return {
    id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    rating: restaurant.rating,
    price_band: restaurant.priceBand,
    open_hours: restaurant.openHours,
    ...availability(restaurant, ctx.now(), ctx.config.ENFORCE_OPEN_HOURS),
    distance_km: Math.round(distanceKm(restaurant, deliverTo) * 10) / 10,
    description: restaurant.descriptionClean,
    flags: restaurant.flags,
  };
}

export function presentDish(dish: DishRow, restaurant: RestaurantRow, eater: Eater) {
  const { ok, reasons } = checkDish(dish, eater);
  return {
    id: dish.id,
    restaurant_id: dish.restaurantId,
    name: dish.name,
    veg_type: dish.vegType,
    jain_friendly: dish.jainFriendly,
    spice_level: dish.spiceLevel,
    allergens: dish.allergens,
    price: dish.price,
    prep_minutes: dish.prepMinutes,
    rating: dish.rating,
    eta_minutes: etaMinutes([dish.prepMinutes], distanceKm(restaurant, eater)),
    safe_for_you: ok,
    blocked_reasons: reasons,
  };
}
