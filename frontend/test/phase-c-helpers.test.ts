import { describe, expect, it } from "vitest";
import { filterRules, hiddenSummary, plainBlockReason } from "../lib/ui/filter-summary";
import { clarifyOptions } from "../lib/ui/quick-replies";
import { starterPrompts } from "../lib/ui/starter-prompts";
import { dishNamesFrom, traceArguments, traceLabel } from "../lib/ui/trace-label";

describe("starterPrompts", () => {
  it("gives four prompts that name the diet, meal and city", () => {
    const prompts = starterPrompts({ diet: "veg", city: "Bengaluru", slot: "dinner" });
    expect(prompts).toHaveLength(4);
    expect(prompts[0]).toBe("Veg dinner for 2 under ₹400");
    expect(prompts[1]).toBe("Best-rated South Indian in Bengaluru");
  });

  it("leaves the diet word out for non-veg users", () => {
    expect(starterPrompts({ diet: "nonveg", city: "Delhi", slot: "lunch" })[0]).toBe(
      "Lunch for 2 under ₹400",
    );
  });

  it("never suggests a cuisine with no Jain dishes in that city", () => {
    expect(starterPrompts({ diet: "jain", city: "Mumbai", slot: "dinner" })[1]).toBe(
      "Best-rated South Indian in Mumbai",
    );
    expect(starterPrompts({ diet: "veg", city: "Mumbai", slot: "dinner" })[1]).toBe(
      "Best-rated street food in Mumbai",
    );
  });
});

describe("clarifyOptions", () => {
  it("reads a list numbered with keycap emoji (gpt-oss on Groq)", () => {
    const reply =
      "What would you like for a late-night treat?\n1\uFE0F\u20E3 Masala Dosa (South Indian)\n" +
      "2\uFE0F\u20E3 Veg Hakka Noodles (Chinese)\n3\uFE0F\u20E3 Gulab Jamun (Desserts)";
    expect(clarifyOptions(reply)).toEqual(["Masala Dosa", "Veg Hakka Noodles", "Gulab Jamun"]);
  });

  it("finds options written as a statement before the question", () => {
    const reply =
      "Hey Ravi! Late night cravings? Since it's past midnight, I can get you some delicious veg " +
      "options like a warm Paneer Tikka, some comforting Dal Makhani with Naan, or a cheesy Veg " +
      "Pizza. What sounds good to you?";
    expect(clarifyOptions(reply)).toEqual(["Paneer Tikka", "Dal Makhani with Naan", "Veg Pizza"]);
  });

  it("finds options in an earlier question when the reply ends with another one", () => {
    const reply =
      "Hi Ravi! Late night craving? Since you're vegetarian, how about some nice paneer tikka, " +
      "a warm bowl of dal makhani, or some street-style veg noodles? What sounds good to you?";
    expect(clarifyOptions(reply)).toEqual([
      "Paneer tikka",
      "Bowl of dal makhani",
      "Street-style veg noodles",
    ]);
  });

  it("reads options with a leading verb and long dish names (live Gemini replies)", () => {
    expect(
      clarifyOptions(
        "Hi Eval! It's lunchtime—would you like to go for some comforting South Indian Idli " +
          "Sambar, a rich North Indian Paneer Butter Masala with Jeera Rice, or maybe some " +
          "Schezwan Fried Rice? Let me know what sounds good!",
      ),
    ).toEqual([
      "South Indian Idli Sambar",
      "North Indian Paneer Butter Masala",
      "Schezwan Fried Rice",
    ]);
    expect(
      clarifyOptions(
        "Hi Eval user! Since it's lunchtime, how about some delicious North Indian Paneer Butter " +
          "Masala with Jeera Rice, or perhaps some comforting South Indian Idli Sambar? What are " +
          "you in the mood for?",
      ),
    ).toEqual(["North Indian Paneer Butter Masala", "South Indian Idli Sambar"]);
  });

  it("reads a bulleted list", () => {
    expect(
      clarifyOptions("What are you in the mood for?\n- Masala dosa\n- Paneer tikka\n- Chaat"),
    ).toEqual(["Masala dosa", "Paneer tikka", "Chaat"]);
  });

  it("reads bold options and trims descriptions", () => {
    expect(
      clarifyOptions(
        "Would you like **South Indian** (light), **North Indian** or **some chaat**?",
      ),
    ).toEqual(["South Indian", "North Indian", "Chaat"]);
  });

  it("reads 'A, B or C?'", () => {
    expect(clarifyOptions("Sure! Would you like dosa, biryani or chaat?")).toEqual([
      "Dosa",
      "Biryani",
      "Chaat",
    ]);
  });

  it("drops filler words such as 'or maybe some' (seen in a real reply)", () => {
    expect(
      clarifyOptions(
        "Would you like some comforting veg Biryani, a creamy Paneer Tikka, or maybe some Dosa? Let me know!",
      ),
    ).toEqual(["Veg Biryani", "Paneer Tikka", "Dosa"]);
  });

  it("returns nothing when there are no clear options", () => {
    expect(clarifyOptions("What would you like to eat?")).toEqual([]);
    expect(clarifyOptions("Here is your order preview. Shall I place it?")).toEqual([]);
  });

  it("keeps at most three and drops long sentences", () => {
    const text =
      "- A\n- Dosa\n- Idli\n- Vada\n- A very long option that is really a full sentence here";
    expect(clarifyOptions(text)).toEqual(["Dosa", "Idli", "Vada"]);
  });
});

describe("filter summary", () => {
  it("says which rules are on", () => {
    expect(filterRules({ diet: "veg", allergens: ["peanut", "tree_nut"], open_now: true })).toBe(
      "Veg only · no peanut, tree nut · open now",
    );
    expect(filterRules({ diet: "nonveg", allergens: [] })).toBe("");
  });

  it("counts what was hidden", () => {
    expect(hiddenSummary({ by_diet: 7, by_allergens: 2, closed_restaurants: 1 })).toBe(
      "7 dishes hidden for your diet, 2 for your allergies, 1 closed restaurant",
    );
    expect(hiddenSummary({ by_diet: 0, by_allergens: 0, closed_restaurants: 0 })).toBe("");
  });

  it("fixes the server's 'a egg dish'", () => {
    expect(plainBlockReason("This is a egg dish, but the user's diet is veg.")).toBe(
      "This is an egg dish, but your diet is veg.",
    );
    expect(plainBlockReason("This is a nonveg dish, but the user's diet is veg.")).toBe(
      "This is a non-veg dish, but your diet is veg.",
    );
  });

  it("speaks to the user, not about them", () => {
    expect(plainBlockReason("This is egg, but the user's diet is veg.")).toBe(
      "This is egg, but your diet is veg.",
    );
    expect(plainBlockReason("Contains dairy, which the user is allergic to.")).toBe(
      "Contains dairy, which you are allergic to.",
    );
  });
});

describe("traceArguments", () => {
  it("lists arguments in plain words with rupees", () => {
    expect(
      traceArguments({ query: "dosa", max_price: 400, veg_only: true, cuisine: undefined }),
    ).toEqual(["query: dosa", "max_price: ₹400", "veg_only: true"]);
  });

  it("never shows anything that looks like a credential", () => {
    expect(
      traceArguments({ token: "tg_live_x", api_key: "k", Authorization: "Bearer y", q: "a" }),
    ).toEqual(["q: a"]);
  });

  it("handles no arguments", () => {
    expect(traceArguments({})).toEqual([]);
    expect(traceArguments(undefined)).toEqual([]);
  });
});

describe("dish names in the trace", () => {
  it("names a removed dish from an earlier result", () => {
    const names = dishNamesFrom([
      { restaurants: [{ top_matching_dishes: [{ id: "D1209", name: "Chole Bhature (Combo)" }] }] },
      { cart: { items: [] } },
    ]);
    const label = traceLabel("update_cart_item", { dish_id: "D1209", quantity: 0 }, {}, names);
    expect(label.action).toBe("Remove Chole Bhature (Combo)");
  });
});
