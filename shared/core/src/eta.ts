/** Delivery time: cooking time plus travel time based on straight-line distance. */
import type { LatLng } from "./types";

export const AVERAGE_SPEED_KMPH = 20;
export const PICKUP_MINUTES = 5;
const EARTH_RADIUS_KM = 6371;

/** Haversine: straight-line distance between two points on the globe. */
export function distanceKm(from: LatLng, to: LatLng): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(to.lat - from.lat);
  const dLng = radians(to.lng - from.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function travelMinutes(km: number): number {
  return Math.ceil((km / AVERAGE_SPEED_KMPH) * 60 + PICKUP_MINUTES);
}

/** For a cart, pass every dish's prep time: they cook in parallel, so the slowest one counts. */
export function etaMinutes(prepMinutes: number[], km: number): number {
  return Math.max(0, ...prepMinutes) + travelMinutes(km);
}
