import { describe, expect, it } from "vitest";
import { allowNullOptions, dropNulls } from "../lib/agent/nullable-options";

describe("allowNullOptions", () => {
  const schema = {
    type: "object",
    properties: {
      dish_id: { type: "string" },
      cuisine: { type: "string" },
      veg_only: { type: "boolean" },
      sort: { type: "string", enum: ["rating", "eta"] },
    },
    required: ["dish_id"],
    additionalProperties: false,
  };

  it("lets optional fields be null and keeps required ones strict", () => {
    const out = allowNullOptions(schema);
    expect(out.properties.dish_id).toEqual({ type: "string" });
    expect(out.properties.cuisine).toEqual({ type: ["string", "null"] });
    expect(out.properties.veg_only).toEqual({ type: ["boolean", "null"] });
    expect(out.properties.sort).toEqual({
      type: ["string", "null"],
      enum: ["rating", "eta", null],
    });
    expect(out.additionalProperties).toBe(false);
  });

  it("does not change the original schema", () => {
    allowNullOptions(schema);
    expect(schema.properties.cuisine).toEqual({ type: "string" });
  });
});

describe("dropNulls", () => {
  it("removes null options so the server sees 'not given'", () => {
    expect(dropNulls({ query: "dosa", cuisine: null, limit: 5 })).toEqual({
      query: "dosa",
      limit: 5,
    });
  });

  it("keeps false and 0, which are real values", () => {
    expect(dropNulls({ veg_only: false, spice_min: 0 })).toEqual({ veg_only: false, spice_min: 0 });
  });
});
