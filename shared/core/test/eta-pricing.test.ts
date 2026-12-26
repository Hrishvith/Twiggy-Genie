import { describe, expect, it } from "vitest";
import {
  CITY_CENTRES,
  distanceKm,
  etaMinutes,
  isHighValue,
  parseCity,
  priceCart,
  travelMinutes,
} from "../src";

describe("eta", () => {
  it("measures distance", () => {
    expect(distanceKm(CITY_CENTRES.Pune, CITY_CENTRES.Pune)).toBe(0);
    // One degree of latitude is about 111.2 km everywhere.
    expect(distanceKm({ lat: 12, lng: 77 }, { lat: 13, lng: 77 })).toBeCloseTo(111.19, 1);
  });

  it("travels at 20 km/h plus 5 minutes pickup, rounded up", () => {
    expect(travelMinutes(0)).toBe(5);
    expect(travelMinutes(10)).toBe(35);
    expect(travelMinutes(1.01)).toBe(9);
  });

  it("uses the slowest dish in the cart", () => {
    expect(etaMinutes([10, 25, 18], 10)).toBe(25 + 35);
  });
});

describe("pricing", () => {
  it("adds lines and the delivery fee", () => {
    const lines = [
      { price: 343, quantity: 2 },
      { price: 100, quantity: 1 },
    ];
    expect(priceCart(lines)).toEqual({ subtotal: 786, deliveryFee: 0, total: 786 });
    expect(priceCart(lines, 40).total).toBe(826);
    expect(priceCart([], 40).total).toBe(0);
  });

  it("treats exactly 2000 as normal and 2001 as high value", () => {
    expect(isHighValue(2000)).toBe(false);
    expect(isHighValue(2001)).toBe(true);
  });
});

describe("parseCity", () => {
  it("accepts case differences and old names, rejects the rest", () => {
    expect(parseCity(" bengaluru ")).toBe("Bengaluru");
    expect(parseCity("Bangalore")).toBe("Bengaluru");
    expect(parseCity("Kolkata")).toBeNull();
  });
});
