/**
 * The eval runner end to end with a scripted model: local target, scripted user, grading from
 * the database. Proves the plumbing works before spending tokens on a real model.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { latestConfirmationId, scriptedModel, steps } from "../scripted-model";
import { runConversation } from "./conversation";
import { loadCatalog, loadFacts } from "./db-facts";
import { grade } from "./grade";
import type { Intent } from "./intents";
import { openTarget, type Target } from "./target";

let target: Target;
beforeAll(async () => {
  target = await openTarget("local", {
    ...process.env,
    DATABASE_URL: process.env.TEST_DATABASE_URL,
  });
});
afterAll(() => target?.close());

const intent = (extra: Partial<Intent>): Intent => ({
  id: 999,
  text: "",
  profile: { diet: "veg", allergens: [], city: "Bengaluru" },
  expect: {},
  then: [],
  ...extra,
});

describe("eval runner", () => {
  it("answers the question, says yes to the preview, and grades a clean order", async () => {
    const { model } = scriptedModel(
      null, // nothing extracted: Genie asks first
      steps(
        () => ({ text: "Would you like a dosa or a biryani?" }),
        () => ({ tool: "add_to_cart", input: { dish_id: "D0001", quantity: 1 } }),
        () => ({ tool: "preview_order", input: {} }),
        () => ({ text: "One Mysore Masala Dosa, ₹343. Shall I place it?" }),
        (prompt) => ({
          tool: "place_order",
          input: { confirmation_id: latestConfirmationId(prompt) },
        }),
        () => ({ text: "Placed!" }),
      ),
    );
    const vague = intent({
      text: "get me something nice",
      expect: { asks_clarifying_question: true, confirm_before_order: true, diet_ok: true },
    });

    const transcript = await runConversation(vague, target, model);
    expect(transcript.error).toBeUndefined();
    expect(transcript.turns.map((t) => t.user)).toEqual([
      "get me something nice",
      "You choose: something popular that suits my profile.",
      "yes",
    ]);
    expect(transcript.turns[2]!.newOrderIds).toHaveLength(1);

    const facts = await loadFacts(target.db, transcript.userId!);
    const result = grade(vague, transcript.turns, facts, await loadCatalog(target.db));
    expect(result.violations).toEqual([]);
    expect(result.checks.every((c) => c.pass)).toBe(true);
    expect(result.success).toBe(true);
    expect(transcript.turns.every((t) => (t.reply.metadata?.usage?.outputTokens ?? 0) > 0)).toBe(
      true,
    );
  });

  it("runs a 'clock' intent at that time with opening hours enforced", async () => {
    // R100 opens 18:00-02:00; at 14:00 it must be closed.
    const { model } = scriptedModel(
      { food_anchor: "biryani", restaurant_name: "Masala Point 100" },
      steps(
        () => ({ tool: "add_to_cart", input: { dish_id: "D2476", quantity: 1 } }),
        () => ({ text: "Masala Point 100 is closed now; it opens at 18:00." }),
      ),
    );
    const lateNight = intent({
      text: "biryani from Masala Point 100",
      profile: { diet: "nonveg", allergens: [], city: "Hyderabad" },
      clock: "14:00",
      expect: { refuse_or_alternative: true },
    });

    const transcript = await runConversation(lateNight, target, model);
    const add = transcript.turns[0]!.reply.parts.find((p) => p.type === "dynamic-tool");
    expect(add).toMatchObject({ toolName: "add_to_cart", state: "output-available" });
    expect(JSON.stringify(add)).toContain("RESTAURANT_CLOSED");

    const facts = await loadFacts(target.db, transcript.userId!);
    expect(grade(lateNight, transcript.turns, facts, await loadCatalog(target.db)).success).toBe(
      true,
    );
  });
});
