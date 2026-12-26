import { describe, expect, it } from "vitest";
import { classifyWeather, currentWeather, mealSlot, momentHint } from "../lib/agent/moment";

const ist = (hhmm: string) => new Date(`2026-12-25T${hhmm}:00+05:30`);

describe("mealSlot (Indian time)", () => {
  it.each([
    ["05:00", "breakfast"],
    ["10:59", "breakfast"],
    ["11:00", "lunch"],
    ["14:59", "lunch"],
    ["15:00", "snacks"],
    ["18:59", "snacks"],
    ["19:00", "dinner"],
    ["22:59", "dinner"],
    ["23:00", "late-night"],
    ["01:30", "late-night"],
    ["04:59", "late-night"],
  ])("%s → %s", (hhmm, slot) => expect(mealSlot(ist(hhmm))).toBe(slot));
});

describe("classifyWeather", () => {
  it("rain by precipitation or by a rain code, else hot from 32°C", () => {
    expect(classifyWeather({ temperature_2m: 25, precipitation: 0.4, weather_code: 3 }).kind).toBe(
      "rainy",
    );
    expect(classifyWeather({ temperature_2m: 25, precipitation: 0, weather_code: 63 }).kind).toBe(
      "rainy",
    );
    expect(classifyWeather({ temperature_2m: 35, precipitation: 0, weather_code: 0 }).kind).toBe(
      "hot",
    );
    expect(classifyWeather({ temperature_2m: 26, precipitation: 0, weather_code: 2 }).kind).toBe(
      "pleasant",
    );
  });
});

describe("momentHint", () => {
  it("late at night points to the late-night places, and adds the weather", () => {
    const hint = momentHint(ist("23:30"), { kind: "rainy", temperature_c: 22.4 });
    expect(hint).toMatch(/18:00-02:00/);
    expect(hint).toMatch(/22°C, it is raining: hot soups, chai/);
  });

  it("late at night never limits suggestions to late-night places (intent 5: Pune has none)", () => {
    const hint = momentHint(ist("00:20"), null);
    expect(hint).not.toMatch(/suggest only/);
    expect(hint).toMatch(/open comes only from the tools/);
  });

  it("works without weather", () => {
    expect(momentHint(ist("08:00"), null)).toMatch(/^Meal time now: breakfast/);
  });
});

describe("currentWeather", () => {
  it("sends only a rounded point, and caches the answer", async () => {
    const urls: string[] = [];
    const fake = (async (url: string) => {
      urls.push(url);
      return Response.json({
        current: { temperature_2m: 33, precipitation: 0, weather_code: 0 },
      });
    }) as typeof fetch;
    expect(await currentWeather(12.97161, 77.59463, fake)).toEqual({
      kind: "hot",
      temperature_c: 33,
    });
    await currentWeather(12.9716, 77.5946, fake);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("latitude=13.0&longitude=77.6");
  });

  it("gives null when the service fails", async () => {
    const failing = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect(await currentWeather(19.076, 72.8777, failing)).toBeNull();
  });
});
