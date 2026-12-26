/**
 * Opening hours, always in Indian time no matter where the server runs.
 * Hours look like "10:00-23:00". "18:00-02:00" crosses midnight: open at 01:00, closed at 14:00.
 */

const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60_000;
/** IST is UTC+5:30 all year (India has no daylight saving), so a fixed offset is safe. */
const IST_OFFSET_MINUTES = 5 * 60 + 30;

function istMinuteOfDay(now: Date): number {
  return (Math.floor(now.getTime() / MS_PER_MINUTE) + IST_OFFSET_MINUTES) % MINUTES_PER_DAY;
}

function parseHours(openHours: string): { opens: number; closes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(openHours);
  if (!match) throw new Error(`Bad open_hours: "${openHours}"`);
  const [openHour, openMinute, closeHour, closeMinute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  return { opens: openHour * 60 + openMinute, closes: closeHour * 60 + closeMinute };
}

/** The opening minute is open; the closing minute is already closed. */
export function isOpenAt(openHours: string, now: Date): boolean {
  const { opens, closes } = parseHours(openHours);
  const minute = istMinuteOfDay(now);
  const crossesMidnight = closes <= opens;
  return crossesMidnight ? minute >= opens || minute < closes : minute >= opens && minute < closes;
}

/** The next time the doors open, strictly after `now`. */
export function nextOpening(openHours: string, now: Date): Date {
  const { opens } = parseHours(openHours);
  const wait = (opens - istMinuteOfDay(now) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const startOfMinute = Math.floor(now.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE;
  return new Date(startOfMinute + (wait || MINUTES_PER_DAY) * MS_PER_MINUTE);
}

export interface Availability {
  /** The restaurant's own switch in the database. False means closed all day. */
  is_open: boolean;
  /** True when is_open and the current Indian time is inside open_hours. */
  open_now: boolean;
  /** Whether add_to_cart, preview and place will work right now. */
  accepting_orders: boolean;
  /** When ordering becomes possible again; null if it is possible now or unknown (closed today). */
  opens_at: string | null;
}

/**
 * Combines the database switch with opening hours. With `enforceHours` off (our default, see
 * README), only `is_open` blocks orders; the hours are still reported so nobody is misled.
 */
export function availability(
  restaurant: { isOpen: boolean; openHours: string },
  now: Date,
  enforceHours: boolean,
): Availability {
  const insideHours = isOpenAt(restaurant.openHours, now);
  const openNow = restaurant.isOpen && insideHours;
  const accepting = restaurant.isOpen && (insideHours || !enforceHours);
  const opensAt =
    !accepting && restaurant.isOpen ? nextOpening(restaurant.openHours, now).toISOString() : null;
  return {
    is_open: restaurant.isOpen,
    open_now: openNow,
    accepting_orders: accepting,
    opens_at: opensAt,
  };
}
