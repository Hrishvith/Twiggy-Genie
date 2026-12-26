/**
 * Checks the colour tokens in app/globals.css against WCAG 2.2 AA: 4.5:1 for text, 3:1 for
 * shapes that carry meaning (input borders, diet marks, stars, the focus ring).
 * If someone changes a colour and breaks contrast, this test fails.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const tokens = Object.fromEntries(
  [...root.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map(([, name, hex]) => [name, hex]),
);

/** Relative luminance, as WCAG defines it. */
function luminance(hex: string | undefined = "") {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string) {
  const x = luminance(tokens[a]);
  const y = luminance(tokens[b]);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["foreground", "muted"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["primary", "background"],
  ["primary", "card"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["success", "card"],
  ["success", "success-surface"],
  ["warning", "card"],
  ["warning", "warning-surface"],
  ["destructive", "card"],
  ["destructive", "danger-surface"],
];

const SHAPE_PAIRS: [string, string][] = [
  ["input", "card"],
  ["ring", "background"],
  ["veg", "card"],
  ["egg", "card"],
  ["nonveg", "card"],
  ["rating", "card"],
];

describe("colour tokens", () => {
  it("are all read from globals.css", () => {
    for (const [a, b] of [...TEXT_PAIRS, ...SHAPE_PAIRS]) {
      expect(tokens[a], a).toMatch(/^#/);
      expect(tokens[b], b).toMatch(/^#/);
    }
  });

  it.each(TEXT_PAIRS)("text %s on %s is at least 4.5:1", (text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SHAPE_PAIRS)("shape %s on %s is at least 3:1", (shape, surface) => {
    expect(contrast(shape, surface)).toBeGreaterThanOrEqual(3);
  });
});
