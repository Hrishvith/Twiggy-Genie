import { describe, expect, it } from "vitest";
import { biteCycle, CYCLE_SECONDS } from "../lib/ui/bite-cycle";

describe("biteCycle", () => {
  it("starts at rest with the mouth shut", () => {
    expect(biteCycle(0)).toEqual({ lift: 0, mouth: 0 });
  });

  it("reaches the mouth, opens it, and chews", () => {
    expect(biteCycle(1.3)).toEqual({ lift: 1, mouth: 1 });
    expect(biteCycle(2).lift).toBe(1);
  });

  it("ends the chew with the mouth shut, then lowers and rests", () => {
    expect(biteCycle(2.599).mouth).toBeLessThan(0.01);
    const lowering = biteCycle(3.2);
    expect(lowering.lift).toBeGreaterThan(0);
    expect(lowering.lift).toBeLessThan(1);
    expect(biteCycle(4.5)).toEqual({ lift: 0, mouth: 0 });
  });

  it("repeats every cycle and stays in range", () => {
    expect(biteCycle(0.7 + CYCLE_SECONDS)).toEqual(biteCycle(0.7));
    for (let t = 0; t < CYCLE_SECONDS; t += 0.05) {
      const { lift, mouth } = biteCycle(t);
      expect(lift).toBeGreaterThanOrEqual(0);
      expect(lift).toBeLessThanOrEqual(1);
      expect(mouth).toBeGreaterThanOrEqual(0);
      expect(mouth).toBeLessThanOrEqual(1);
    }
  });
});
