/**
 * The timing of the background diner's bite loop, kept as plain maths so it can be unit tested
 * and the 3D scene only has to read two numbers each frame.
 *
 * One cycle lasts CYCLE_SECONDS: lift the slice to the mouth, chew, lower it, rest.
 *   lift  0 = slice resting over the table, 1 = slice at the mouth
 *   mouth 0 = closed, 1 = wide open
 */
export const CYCLE_SECONDS = 5;

const LIFT_END = 1.3;
const CHEW_END = 2.6;
const LOWER_END = 3.8;

/** Smooth start and stop between 0 and 1. */
function ease(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

export function biteCycle(seconds: number): { lift: number; mouth: number } {
  const p = ((seconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;

  if (p < LIFT_END) {
    const lift = ease(p / LIFT_END);
    // The mouth starts opening as the slice gets close.
    return { lift, mouth: Math.max(0, (lift - 0.6) / 0.4) };
  }
  if (p < CHEW_END) {
    // Chew: open-shut a few times, ending shut. The frequency is picked so cos() is 0 at CHEW_END.
    const k = (2.5 * Math.PI) / (CHEW_END - LIFT_END);
    return { lift: 1, mouth: Math.abs(Math.cos((p - LIFT_END) * k)) };
  }
  if (p < LOWER_END) {
    return { lift: 1 - ease((p - CHEW_END) / (LOWER_END - CHEW_END)), mouth: 0 };
  }
  return { lift: 0, mouth: 0 };
}
