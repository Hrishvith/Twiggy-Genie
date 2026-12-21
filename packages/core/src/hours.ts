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
