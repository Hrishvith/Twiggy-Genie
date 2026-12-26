import { describe, expect, it } from "vitest";
import { askOptionsFrom } from "../lib/agent/ask-options";
import { genieInstructions } from "../lib/agent/system-prompt";

const dish = (name: string, safe = true) => ({ name, safe_for_you: safe });

describe("askOptionsFrom", () => {
  it("groups safe dishes by cuisine, without restaurant names or sizes", () => {
    const options = askOptionsFrom({
      restaurants: [
        {
          name: "Dosa Junction 7",
          cuisine: "South Indian",
          top_matching_dishes: [dish("Rava Upma (Large)"), dish("Rava Upma"), dish("Idli")],
        },
        { cuisine: "Biryani", top_matching_dishes: [dish("Chicken Biryani", false)] },
        { cuisine: "Chinese", top_matching_dishes: [dish("Veg Hakka Noodles")] },
      ],
    });
    expect(options).toEqual([
      { cuisine: "South Indian", dishes: ["Rava Upma", "Idli"] },
      { cuisine: "Chinese", dishes: ["Veg Hakka Noodles"] },
    ]);
    expect(JSON.stringify(options)).not.toContain("Junction");
  });

  it("returns nothing for an unexpected result", () => {
    expect(askOptionsFrom(null)).toEqual([]);
    expect(askOptionsFrom({ error: { code: "X" } })).toEqual([]);
  });
});

describe("ASK instructions", () => {
  const profile = {
    name: "Ravi",
    diet: "veg",
    allergens: [],
    default_budget: 300,
    city: "Bengaluru",
    address_line: "City centre",
  } as never;
  const ask = { move: "ASK", reason: "no food anchor" } as never;
  const now = new Date("2026-12-27T14:00:00Z");

  it("limits the options to the real list", () => {
    const text = genieInstructions(profile, ask, now, false, null, [
      { cuisine: "South Indian", dishes: ["Idli"] },
    ]);
    expect(text).toContain('[{"cuisine":"South Indian","dishes":["Idli"]}]');
    expect(text).toContain("Never name food that is not in the list");
  });

  it("asks about cuisines when the search found nothing", () => {
    expect(genieInstructions(profile, ask, now, false, null, [])).toContain("not specific dishes");
  });
});
