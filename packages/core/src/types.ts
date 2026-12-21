/**
 * Shared vocabulary: diets, allergens, cities, and the few fields the rules need.
 * Everything else (database, API, MCP tools) derives its enums from these lists.
 */

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;
export type VegType = (typeof VEG_TYPES)[number];

/** The only allergens the dataset labels. We cannot protect against anything else. */
export const ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export type City = (typeof CITIES)[number];

export interface LatLng {
  lat: number;
  lng: number;
}

/** Default delivery point for a user who has not set an address yet. */
export const CITY_CENTRES: Record<City, LatLng> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

const CITY_ALIASES: Record<string, City> = {
  bangalore: "Bengaluru",
  bombay: "Mumbai",
  "new delhi": "Delhi",
  madras: "Chennai",
};

/** Accepts any letter case and the common old names. Returns null for a city we do not serve. */
export function parseCity(input: string): City | null {
  const key = input.trim().toLowerCase();
  return CITIES.find((city) => city.toLowerCase() === key) ?? CITY_ALIASES[key] ?? null;
}
