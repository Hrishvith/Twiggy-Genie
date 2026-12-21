/** Request fields shared by signup, profile update and the eval token. */
import {
  ALLERGENS,
  CITIES,
  CITY_CENTRES,
  DIETS,
  distanceKm,
  normaliseAllergens,
  parseCity,
} from "@twiggy/core";
import { z } from "zod";

/** Accepts everyday words ("nuts", "milk"). Refuses words we cannot protect against. */
export const allergensField = z
  .array(z.string().max(100))
  .max(30)
  .transform((input, ctx) => {
    const { allergens, unrecognised } = normaliseAllergens(input);
    if (unrecognised.length > 0) {
      const message = `Unknown allergens: ${unrecognised.join(", ")}. We can only protect against: ${ALLERGENS.join(", ")}.`;
      ctx.addIssue({ code: "custom", message });
    }
    return allergens;
  });

export const cityField = z.string().transform((input, ctx) => {
  const city = parseCity(input);
  if (city) return city;
  ctx.addIssue({ code: "custom", message: `We only serve ${CITIES.join(", ")}.` });
  return z.NEVER;
});

export const dietField = z.enum(DIETS);
export const budgetField = z.number().int().positive().max(1_000_000);

const MAX_KM_FROM_CENTRE = 50;

export const profileBody = z
  .object({
    diet: dietField,
    allergens: allergensField,
    default_budget: budgetField.nullable(),
    city: cityField,
    address_line: z.string().trim().min(3).max(300),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .superRefine(({ city, lat, lng }, ctx) => {
    if (lat === undefined && lng === undefined) return;
    if (lat === undefined || lng === undefined) {
      ctx.addIssue({ code: "custom", message: "Send both lat and lng, or neither." });
    } else if (distanceKm(CITY_CENTRES[city], { lat, lng }) > MAX_KM_FROM_CENTRE) {
      // Search is by city, so a pin in another city would give absurd delivery times.
      ctx.addIssue({ code: "custom", message: `This location is not in ${city}.` });
    }
  })
  .transform((body) => ({
    diet: body.diet,
    allergens: body.allergens,
    defaultBudget: body.default_budget,
    city: body.city,
    address: { line: body.address_line, lat: body.lat, lng: body.lng },
  }));
