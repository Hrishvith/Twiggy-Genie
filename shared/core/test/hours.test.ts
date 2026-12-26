import { describe, expect, it } from "vitest";
import { isOpenAt, nextOpening } from "../src";

/** A moment given in Indian time. */
const ist = (time: string, day = "2026-12-22") => new Date(`${day}T${time}:00+05:30`);

describe("isOpenAt", () => {
  it.each([
    ["18:00-02:00", "01:00", true],
    ["18:00-02:00", "14:00", false],
    ["18:00-02:00", "18:00", true],
    ["18:00-02:00", "02:00", false],
    ["18:00-02:00", "00:00", true],
    ["10:00-23:00", "09:59", false],
    ["10:00-23:00", "10:00", true],
    ["10:00-23:00", "22:59", true],
    ["10:00-23:00", "23:00", false],
    ["10:00-23:00", "03:00", false],
  ])("%s at %s -> %s", (hours, time, expected) => {
    expect(isOpenAt(hours, ist(time))).toBe(expected);
  });

  it("refuses hours it cannot read", () => {
    expect(() => isOpenAt("all day", new Date())).toThrow("Bad open_hours");
  });
});

describe("nextOpening", () => {
  it("is later today when we have not opened yet", () => {
    expect(nextOpening("10:00-23:00", ist("08:30"))).toEqual(ist("10:00"));
  });
  it("is tomorrow after closing time", () => {
    expect(nextOpening("10:00-23:00", ist("23:30"))).toEqual(ist("10:00", "2026-12-23"));
  });
});
