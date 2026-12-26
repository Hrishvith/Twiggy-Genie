import { describe, expect, it } from "vitest";
import type { ToolEvent } from "../lib/agent/facts";
import {
  LAST_STEP_INSTRUCTION,
  MAX_STEPS,
  planStep,
  PREVIEW_READY_INSTRUCTION,
  previewRefusedInstruction,
  SEARCH_LIMIT,
  SEARCHED_ENOUGH_INSTRUCTION,
} from "../lib/agent/step-plan";

const TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "clear_cart",
  "preview_order",
  "place_order",
];
const event = (name: string, ok = true): ToolEvent => ({
  kind: "tool",
  name,
  input: {},
  ok,
  result: undefined,
});
const searches = (n: number) => Array.from({ length: n }, () => event("search_restaurants"));

describe("planStep", () => {
  it("leaves a normal step alone", () => {
    expect(planStep(0, [], TOOLS)).toEqual({});
    expect(planStep(3, [event("search_restaurants"), event("get_menu")], TOOLS)).toEqual({});
  });

  it("gives the last step no tools", () => {
    expect(planStep(MAX_STEPS - 1, [], TOOLS)).toEqual({
      activeTools: [],
      instruction: LAST_STEP_INSTRUCTION,
    });
  });

  it("after a preview, keeps only place_order (the gate still checks it)", () => {
    const plan = planStep(2, [event("add_to_cart"), event("preview_order")], TOOLS);
    expect(plan).toEqual({ activeTools: ["place_order"], instruction: PREVIEW_READY_INSTRUCTION });
  });

  it("a cart change after the preview means it is no longer ready", () => {
    expect(planStep(3, [event("preview_order"), event("add_to_cart")], TOOLS)).toEqual({});
  });

  it("after a refused preview, no tools: explain the server's reason (intents 34 and 50)", () => {
    const refused: ToolEvent = {
      ...event("preview_order", false),
      result: {
        error: {
          code: "OVER_MAX_TOTAL",
          message: "Total is over 150.",
          hint: "Pick a cheaper dish.",
        },
      },
    };
    expect(planStep(3, [event("add_to_cart"), refused], TOOLS)).toEqual({
      activeTools: [],
      instruction: previewRefusedInstruction("OVER_MAX_TOTAL", "Pick a cheaper dish."),
    });
    // Reading the menu or cart after it does not undo the refusal...
    expect(planStep(4, [refused, event("view_cart")], TOOLS).activeTools).toEqual([]);
    // ...but a cart change does: the model may preview the new cart.
    expect(planStep(4, [refused, event("update_cart_item")], TOOLS)).toEqual({});
  });

  it(`takes search and menu away after ${SEARCH_LIMIT} of them`, () => {
    expect(planStep(3, searches(SEARCH_LIMIT - 1), TOOLS)).toEqual({});
    const plan = planStep(4, [...searches(SEARCH_LIMIT - 1), event("get_menu")], TOOLS);
    expect(plan.instruction).toBe(SEARCHED_ENOUGH_INSTRUCTION);
    expect(plan.activeTools).toEqual([
      "add_to_cart",
      "view_cart",
      "clear_cart",
      "preview_order",
      "place_order",
    ]);
  });

  it("the preview rule wins over the search rule", () => {
    const plan = planStep(
      5,
      [...searches(SEARCH_LIMIT), event("add_to_cart"), event("preview_order")],
      TOOLS,
    );
    expect(plan.activeTools).toEqual(["place_order"]);
  });
});
