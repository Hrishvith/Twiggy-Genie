import { describe, expect, it } from "vitest";
import { speakableText, voiceLangFor } from "../lib/ui/voice";

describe("speakableText", () => {
  it("drops markdown marks, links and dish ids", () => {
    expect(
      speakableText("I added **2 × Masala Dosa** (D0001) from [Dosa Co](http://x). Total ₹686."),
    ).toBe("I added 2 × Masala Dosa from Dosa Co. Total ₹686.");
  });
});

describe("voiceLangFor", () => {
  it("Hindi for Devanagari, Indian English otherwise (Hinglish in Latin letters too)", () => {
    expect(voiceLangFor("आपका ऑर्डर आ गया")).toBe("hi-IN");
    expect(voiceLangFor("Aapka order aa gaya")).toBe("en-IN");
  });
});
