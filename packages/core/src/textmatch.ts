/**
 * Fuzzy text matching for search, using trigrams like Postgres' pg_trgm: two words are similar
 * when they share many 3-letter pieces, so "biriyani" still finds "Biryani".
 *
 * Why per word, not the whole query: "paneer biryani" as one string scores "Paneer Butter Masala"
 * as high as "Paneer Biryani". Requiring every word to match somewhere fixes that.
 */

/** Two words count as a match from this score up (0 = nothing shared, 1 = identical). */
export const WORD_MATCH_THRESHOLD = 0.5;

/** Words that say nothing about which dish is wanted. */
const FILLER_WORDS = new Set(
  (
    "a an the some any something anything me i we us my our want wants get order please give " +
    "for from with and or of to in at on food dish dishes meal item items like would love " +
    "need just quick good nice best tasty yummy"
  ).split(" "),
);

export function normaliseWord(word: string): string {
  const lower = word.toLowerCase();
  // "biryanis" -> "biryani", "desserts" -> "dessert". Short words ("gas", "dal") are left alone.
  return lower.length > 4 && lower.endsWith("s") && !lower.endsWith("ss")
    ? lower.slice(0, -1)
    : lower;
}

export function splitWords(text: string): string[] {
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).map(normaliseWord);
}

/** The words of a search query that carry meaning. */
export function queryWords(query: string): string[] {
  return [...new Set(splitWords(query).filter((word) => !FILLER_WORDS.has(word)))];
}

function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const result = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i++) result.add(padded.slice(i, i + 3));
  return result;
}

/** Shared trigrams divided by all trigrams of the two words (Jaccard), like pg_trgm similarity(). */
export function wordSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const left = trigrams(a);
  const right = trigrams(b);
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared++;
  return shared / (left.size + right.size - shared);
}

/** How well one query word matches the best word in `text` (0 to 1). */
export function bestWordScore(queryWord: string, text: string): number {
  return Math.max(0, ...splitWords(text).map((word) => wordSimilarity(queryWord, word)));
}

/** Whole-phrase similarity, for matching a restaurant name such as "Dosa Junction 7". */
export function phraseSimilarity(a: string, b: string): number {
  const left = new Set(splitWords(a).flatMap((word) => [...trigrams(word)]));
  const right = new Set(splitWords(b).flatMap((word) => [...trigrams(word)]));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared++;
  return shared / (left.size + right.size - shared);
}
