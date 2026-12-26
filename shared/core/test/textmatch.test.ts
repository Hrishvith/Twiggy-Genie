import { describe, expect, it } from "vitest";
import {
  bestWordScore,
  phraseSimilarity,
  queryWords,
  WORD_MATCH_THRESHOLD,
  wordSimilarity,
} from "../src";

const matches = (word: string, text: string) => bestWordScore(word, text) >= WORD_MATCH_THRESHOLD;

describe("queryWords", () => {
  it("drops filler words and plurals", () => {
    expect(queryWords("order 10 paneer biryanis for the office")).toEqual([
      "10",
      "paneer",
      "biryani",
      "office",
    ]);
    expect(queryWords("something nice")).toEqual([]);
  });
});

describe("matching", () => {
  it("tolerates small spelling mistakes", () => {
    expect(matches("biriyani", "Paneer Biryani")).toBe(true);
    expect(matches("desert", "Desserts")).toBe(true);
    expect(matches("dosa", "Mysore Masala Dosa (Large)")).toBe(true);
  });

  it("does not match unrelated words", () => {
    expect(matches("curry", "Fruit Custard")).toBe(false);
    expect(matches("jain", "Gulab Jamun")).toBe(false);
    expect(matches("prawn", "Paneer Butter Masala")).toBe(false);
  });

  it("is 1 for equal words and symmetric", () => {
    expect(wordSimilarity("paneer", "paneer")).toBe(1);
    expect(wordSimilarity("paneer", "panner")).toBeCloseTo(wordSimilarity("panner", "paneer"));
  });

  it("matches whole restaurant names, but not a name that only shares words", () => {
    expect(phraseSimilarity("dosa junction 7", "Dosa Junction 7")).toBe(1);
    expect(phraseSimilarity("Spice House 7", "Spice Kitchen 79")).toBeLessThan(0.8);
  });
});

describe("Hinglish queries", () => {
  it("translates food words and drops Hindi filler", () => {
    expect(queryWords("murgh biryani do log ke liye")).toEqual(["chicken", "biryani"]);
    expect(queryWords("bhaiya kuch spicy paneer bhej do, 300 ke andar")).toEqual([
      "spicy",
      "paneer",
      "300",
    ]);
    expect(queryWords("machli fry")).toEqual(["fish", "fry"]);
    expect(queryWords("kuch meetha chahiye")).toEqual(["dessert"]);
  });
});
