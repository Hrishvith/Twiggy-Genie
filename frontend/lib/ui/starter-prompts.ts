/**
 * The four tappable prompts on the empty chat, chosen for the user's diet, city and the time of
 * day, so a first tap always has real matches. The cuisine per city comes from the dataset: it
 * has open restaurants there with many dishes for that diet (checked when this file was written:
 * e.g. Mumbai street food has no Jain dishes, so Jain users in Mumbai get South Indian).
 * No imports: plain data in, strings out, so it is easy to test.
 */
type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
type MealSlot = "breakfast" | "lunch" | "snacks" | "dinner" | "late-night";

const CITY_CUISINE: Record<string, string> = {
  Bengaluru: "South Indian",
  Mumbai: "street food",
  Delhi: "North Indian",
  Hyderabad: "biryani",
  Pune: "street food",
  Chennai: "South Indian",
};
/** Where the default cuisine has no Jain dishes. */
const JAIN_CUISINE: Record<string, string> = {
  Mumbai: "South Indian",
  Hyderabad: "South Indian",
  Pune: "South Indian",
};

const MEAL_WORDS: Record<MealSlot, string> = {
  breakfast: "breakfast",
  lunch: "lunch",
  snacks: "evening snacks",
  dinner: "dinner",
  "late-night": "late-night food",
};

const DIET_WORDS: Record<Diet, string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Veg or egg",
  nonveg: "",
};

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function starterPrompts({
  diet,
  city,
  slot,
}: {
  diet: Diet;
  city: string;
  slot: MealSlot;
}): string[] {
  const dietWord = DIET_WORDS[diet];
  const cuisine = (diet === "jain" ? JAIN_CUISINE[city] : undefined) ?? CITY_CUISINE[city];
  return [
    capitalise(`${dietWord} ${MEAL_WORDS[slot]} for 2 under ₹400`.trim()),
    cuisine ? `Best-rated ${cuisine} in ${city}` : `Best-rated food in ${city}`,
    "Something spicy under ₹300",
    "The fastest delivery near me",
  ];
}
