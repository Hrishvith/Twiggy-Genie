/** Shape of the hand-out JSON files. The seed script validates against this before writing. */
import { z } from "zod";
import { ALLERGENS, CITIES, VEG_TYPES } from "./types";

export const restaurantRow = z.object({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string(),
  city: z.enum(CITIES),
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const dishRow = z.object({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  // The dataset README says 1 to 5, but 430 dishes really are 0 (not spicy at all).
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.enum(ALLERGENS)),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});
