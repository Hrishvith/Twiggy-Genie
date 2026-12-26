/**
 * Time-of-day and weather hints for suggestions. Genie gets them as data in its instructions, so
 * a vague request ("something nice") is answered with food that fits the moment: breakfast in the
 * morning, late-night places first after 23:00, hot soups and chai when it rains, desserts in the
 * heat. A hint only changes what is suggested first: whether a place is open comes only from the
 * tools (EVAL_LOG: intent 5, where "only late-night places" made Genie say everything was closed).
 *
 * Weather comes from Open-Meteo (free, no key). We send the delivery point rounded to 0.1° (about
 * 11 km), never the exact address. Any failure or a slow answer simply means "no weather hint".
 */

export type MealSlot = "breakfast" | "lunch" | "snacks" | "dinner" | "late-night";
export type Weather = { kind: "rainy" | "hot" | "pleasant"; temperature_c: number };

/** The hour (0-23) in India, where every restaurant in the dataset is. */
export function istHour(now: Date): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return Number(hour);
}

/**
 * Breakfast before 11, lunch until 15, snacks until 19, dinner until 23, late-night until 5.
 * (The brief's gaps, 11-12 and 15-16, go to lunch and snacks.)
 */
export function mealSlot(now: Date): MealSlot {
  const hour = istHour(now);
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 19) return "snacks";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late-night";
}

const SLOT_HINT: Record<MealSlot, string> = {
  breakfast: "breakfast: idli, dosa, poha, upma, parathas, light and quick",
  lunch: "lunch: thalis, rice and curry, biryani, filling meals",
  snacks: "evening snacks: chaat, samosa, rolls, sandwiches, chai-time food",
  dinner: "dinner: curries with roti or rice, biryani, a full meal",
  "late-night":
    "late night: if a late-night place (open_hours 18:00-02:00) matches, mention it first. Whether a place is open comes only from the tools: never say places are closed because of the time",
};

const WEATHER_HINT: Record<Weather["kind"], string> = {
  rainy: "it is raining: hot soups, chai, pakoras and warm comfort food fit well",
  hot: "it is hot: cool desserts, ice creams, lassi and light food fit well",
  pleasant: "",
};

/** One line for the instructions, e.g. "Meal time: lunch (...). Weather: 34°C, it is hot: ...". */
export function momentHint(now: Date, weather: Weather | null): string {
  const meal = `Meal time now: ${SLOT_HINT[mealSlot(now)]}.`;
  if (!weather) return meal;
  const extra = WEATHER_HINT[weather.kind];
  return `${meal} Weather: ${Math.round(weather.temperature_c)}°C${extra ? `, ${extra}` : ""}.`;
}

/** WMO weather codes for drizzle, rain, showers and thunderstorms. */
function isRainCode(code: number) {
  return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
}

export function classifyWeather(current: {
  temperature_2m: number;
  precipitation: number;
  weather_code: number;
}): Weather {
  const t = current.temperature_2m;
  if (current.precipitation > 0 || isRainCode(current.weather_code)) {
    return { kind: "rainy", temperature_c: t };
  }
  return { kind: t >= 32 ? "hot" : "pleasant", temperature_c: t };
}

const CACHE_MS = 15 * 60_000;
const TIMEOUT_MS = 1500;
const cache = new Map<string, { at: number; weather: Weather | null }>();

/** Current weather near a point, cached 15 minutes per rounded point. Null when unavailable. */
export async function currentWeather(
  lat: number,
  lng: number,
  fetchFn: typeof globalThis.fetch = fetch,
): Promise<Weather | null> {
  const key = `${lat.toFixed(1)},${lng.toFixed(1)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.weather;

  const [roundedLat, roundedLng] = key.split(",");
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${roundedLat}&longitude=${roundedLng}` +
    "&current=temperature_2m,precipitation,weather_code";
  let weather: Weather | null = null;
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) {
      const body = (await res.json()) as { current?: Parameters<typeof classifyWeather>[0] };
      if (body.current) weather = classifyWeather(body.current);
    }
  } catch {
    // Offline, slow or blocked: suggestions just go without the weather.
  }
  cache.set(key, { at: Date.now(), weather });
  return weather;
}
