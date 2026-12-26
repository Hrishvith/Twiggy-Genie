/**
 * Turns what a person writes ("peanuts", "cashew allergy", "milk and prawns") into our allergen
 * labels. Safety rule: a word we do not understand is reported back, never silently dropped,
 * because dropping it would make the user believe they are protected.
 */
import { ALLERGENS, type Allergen } from "./types";

const SYNONYMS: Record<string, Allergen[]> = {
  // dairy
  milk: ["dairy"],
  lactose: ["dairy"],
  paneer: ["dairy"],
  curd: ["dairy"],
  dahi: ["dairy"],
  yogurt: ["dairy"],
  yoghurt: ["dairy"],
  cheese: ["dairy"],
  butter: ["dairy"],
  ghee: ["dairy"],
  cream: ["dairy"],
  doodh: ["dairy"],
  dudh: ["dairy"],
  makhan: ["dairy"],
  malai: ["dairy"],
  khoya: ["dairy"],
  mawa: ["dairy"],
  chhena: ["dairy"],
  // gluten
  wheat: ["gluten"],
  maida: ["gluten"],
  atta: ["gluten"],
  rava: ["gluten"],
  sooji: ["gluten"],
  suji: ["gluten"],
  gehun: ["gluten"],
  gehu: ["gluten"],
  // soy
  soya: ["soy"],
  soybean: ["soy"],
  tofu: ["soy"],
  // peanut
  groundnut: ["peanut"],
  moongphali: ["peanut"],
  mungfali: ["peanut"],
  moongfali: ["peanut"],
  singdana: ["peanut"],
  "peanut butter": ["peanut"],
  // tree nuts
  "tree nut": ["tree_nut"],
  treenut: ["tree_nut"],
  cashew: ["tree_nut"],
  kaju: ["tree_nut"],
  almond: ["tree_nut"],
  badam: ["tree_nut"],
  pistachio: ["tree_nut"],
  pista: ["tree_nut"],
  walnut: ["tree_nut"],
  akhrot: ["tree_nut"],
  hazelnut: ["tree_nut"],
  pecan: ["tree_nut"],
  // Just "nuts" is ambiguous, so it blocks both kinds.
  nut: ["peanut", "tree_nut"],
  // egg
  anda: ["egg"],
  ande: ["egg"],
  anday: ["egg"],
  // shellfish
  prawn: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  lobster: ["shellfish"],
  jhinga: ["shellfish"],
  jheenga: ["shellfish"],
  kekda: ["shellfish"],
};

/** Words that carry no meaning of their own in an allergy list. */
const FILLER = new Set(["allergy", "allergies", "allergic", "to", "no", "free", "product", "all"]);

export interface NormalisedAllergens {
  allergens: Allergen[];
  /** Phrases we could not map. Callers must reject these, not ignore them. */
  unrecognised: string[];
}

export function normaliseAllergens(inputs: string[]): NormalisedAllergens {
  const found = new Set<Allergen>();
  const unrecognised: string[] = [];

  for (const phrase of inputs.flatMap(splitList)) {
    const matches = lookupPhrase(phrase);
    if (matches) matches.forEach((allergen) => found.add(allergen));
    else unrecognised.push(phrase);
  }

  // Fixed order, so equal inputs always give equal output.
  return { allergens: ALLERGENS.filter((allergen) => found.has(allergen)), unrecognised };
}

/** "Milk, tree_nuts and soy" -> ["milk", "tree nuts", "soy"]; "doodh aur kaju" too. */
function splitList(input: string): string[] {
  return (
    input
      .toLowerCase()
      .replace(/[_-]/g, " ")
      // "and" / "or", also in Hindi ("aur" / "ya").
      .split(/[,;/&+]|\b(?:and|or|aur|ya)\b/)
      .map((part) => part.trim().replace(/\s+/g, " "))
      .filter(Boolean)
  );
}

/** Looks up the whole phrase first, then word by word. Null if any real word is unknown. */
function lookupPhrase(phrase: string): Allergen[] | null {
  const words = phrase
    .split(" ")
    .map(singular)
    .filter((word) => !FILLER.has(word));
  const whole = lookup(words.join(" "));
  if (whole) return whole;

  const perWord = words.map(lookup);
  if (words.length === 0 || perWord.includes(null)) return null;
  return perWord.flatMap((matches) => matches ?? []);
}

function lookup(term: string): Allergen[] | null {
  const label = ALLERGENS.find((allergen) => allergen.replace("_", " ") === term);
  if (label) return [label];
  // Object.hasOwn: a term like "constructor" must not match an inherited property.
  return Object.hasOwn(SYNONYMS, term) ? (SYNONYMS[term] ?? null) : null;
}

/** Good enough for food words: "nuts" -> "nut", "allergies" stays (it is in FILLER). */
function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ies") ? word.slice(0, -1) : word;
}
