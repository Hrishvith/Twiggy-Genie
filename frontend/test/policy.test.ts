import { describe, expect, it } from "vitest";
import type { Extraction } from "../lib/agent/extract";
import {
  askedLastTurn,
  asksForUsual,
  decideNextMove,
  isAffirmative,
  type MoveContext,
  showedOptionsLastTurn,
} from "../lib/agent/policy";
import type { GenieMessage } from "../lib/agent/types";

const nothing: Extraction = {
  is_order_request: true,
  food_anchor: null,
  cuisine: null,
  restaurant_name: null,
  max_total: null,
  max_eta: null,
  spice: null,
  quantity: null,
  refers_to_previous: false,
};
const fresh: MoveContext = {
  askedLastTurn: false,
  hasEarlierToolUse: false,
  showedOptionsLastTurn: false,
  cartItemCount: 0,
};

describe("decideNextMove", () => {
  const cases: {
    why: string;
    extraction: Partial<Extraction>;
    context?: Partial<MoveContext>;
    move: "ASK" | "ACT";
  }[] = [
    { why: '"something nice": nothing concrete', extraction: {}, move: "ASK" },
    { why: '"I am hungry"', extraction: {}, move: "ASK" },
    { why: '"order food" with a quantity only', extraction: { quantity: 2 }, move: "ASK" },
    {
      why: '"make it two", empty cart, no history',
      extraction: { refers_to_previous: true, quantity: 2 },
      move: "ASK",
    },
    {
      why: '"swap the paneer", nothing earlier',
      extraction: { refers_to_previous: true, food_anchor: "paneer" },
      move: "ASK",
    },
    {
      why: '"same again" with nothing earlier',
      extraction: { refers_to_previous: true },
      move: "ASK",
    },
    { why: "a dish", extraction: { food_anchor: "paneer biryani" }, move: "ACT" },
    { why: "a meal", extraction: { food_anchor: "light lunch" }, move: "ACT" },
    { why: "a cuisine", extraction: { cuisine: "Chinese" }, move: "ACT" },
    { why: "a restaurant name", extraction: { restaurant_name: "Spice House 7" }, move: "ACT" },
    {
      why: "spicy, under 300, in 30 minutes (intent 1)",
      extraction: { spice: "spicy", max_total: 300, max_eta: 30 },
      move: "ACT",
    },
    { why: "only a price cap", extraction: { max_total: 250 }, move: "ACT" },
    { why: "only a time limit", extraction: { max_eta: 25 }, move: "ACT" },
    { why: "only a spice level", extraction: { spice: "mild" }, move: "ACT" },
    {
      why: '"make it two" with items in the cart',
      extraction: { refers_to_previous: true, quantity: 2 },
      context: { cartItemCount: 1 },
      move: "ACT",
    },
    {
      why: '"make it two" after earlier tool use',
      extraction: { refers_to_previous: true },
      context: { hasEarlierToolUse: true },
      move: "ACT",
    },
    {
      why: '"swap the paneer" with a cart',
      extraction: { refers_to_previous: true, food_anchor: "paneer" },
      context: { cartItemCount: 2 },
      move: "ACT",
    },
    {
      why: "tracking an order is not a food request",
      extraction: { is_order_request: false },
      move: "ACT",
    },
    {
      why: "a greeting is not a food request",
      extraction: { is_order_request: false },
      move: "ACT",
    },
    {
      why: "vague again after one question: act with defaults",
      extraction: {},
      context: { askedLastTurn: true },
      move: "ACT",
    },
    {
      why: "dangling reference after one question",
      extraction: { refers_to_previous: true },
      context: { askedLastTurn: true },
      move: "ACT",
    },
    {
      why: "a vague request after earlier tool use still asks",
      extraction: {},
      context: { hasEarlierToolUse: true },
      move: "ASK",
    },
    {
      why: '"you choose" right after showing options (EVAL_LOG: intent 29)',
      extraction: {},
      context: { hasEarlierToolUse: true, showedOptionsLastTurn: true },
      move: "ACT",
    },
  ];

  it.each(cases)("$why → $move", ({ extraction, context, move }) => {
    const decision = decideNextMove({ ...nothing, ...extraction }, { ...fresh, ...context });
    expect(decision.move).toBe(move);
    expect(decision.reason.length).toBeGreaterThan(0);
  });
});

describe("isAffirmative", () => {
  const yes = [
    "yes",
    "Yes!",
    "YES PLEASE",
    "yeah",
    "yep",
    "ok",
    "okay, go ahead",
    "sure",
    "confirm",
    "Yes, place order",
    "place it",
    "place the order",
    "Yes, confirm high-value order",
    "haan",
    "haan ji",
    "theek hai",
    "kar do",
    "haan kar do",
    "bilkul",
    "ji",
    "👍",
    "हाँ",
    "yes yes",
    "done",
  ];
  const notYes = [
    "",
    "no",
    "nahi",
    "not yet",
    "wait",
    "yes but make it two",
    "yes, and add a coke",
    "ok what else is there",
    "change something",
    "cancel",
    "maybe",
    "hmm",
    "yes 2",
    "no, place it later",
    "don't place it",
    "mat karo",
    "what is the total?",
    "I'd like to change something in my order.",
    "yes but without onions",
    "na",
    "show me the menu",
    "yes yes yes yes yes yes yes yes yes",
  ];

  it.each(yes)("%j is a yes", (text) => expect(isAffirmative(text)).toBe(true));
  it.each(notYes)("%j is not a yes", (text) => expect(isAffirmative(text)).toBe(false));
});

describe("askedLastTurn", () => {
  const reply = (text: string, extra: Partial<GenieMessage> = {}): GenieMessage => ({
    id: "a",
    role: "assistant",
    parts: [{ type: "text", text }],
    ...extra,
  });
  const preview = {
    type: "dynamic-tool" as const,
    toolName: "preview_order",
    toolCallId: "p",
    state: "output-available" as const,
    input: {},
    output: {},
  };

  it("counts an ASK turn", () => {
    expect(askedLastTurn(reply("Dosa or biryani", { metadata: { move: "ASK" } }))).toBe(true);
  });

  it("counts a question asked in an ACT turn (EVAL_LOG: intent 15)", () => {
    expect(
      askedLastTurn(reply("No chicken biryani in Delhi. Shall I look for butter chicken?")),
    ).toBe(true);
    expect(askedLastTurn(reply("Would you like **Kadai Paneer**?**"))).toBe(true);
  });

  it("does not count statements, a preview's 'shall I place it?', or no reply", () => {
    expect(askedLastTurn(reply("Your order is placed. Is it hot? It will be!"))).toBe(false);
    expect(
      askedLastTurn({
        ...reply("Shall I place it?"),
        parts: [preview, { type: "text", text: "Shall I place it?" }],
      }),
    ).toBe(false);
    expect(askedLastTurn(undefined)).toBe(false);
    expect(askedLastTurn({ id: "u", role: "user", parts: [{ type: "text", text: "why?" }] })).toBe(
      false,
    );
  });
});

describe("showedOptionsLastTurn", () => {
  const tool = (toolName: string) => ({
    type: "dynamic-tool" as const,
    toolName,
    toolCallId: toolName,
    state: "output-available" as const,
    input: {},
    output: {},
  });
  const reply = (...tools: string[]): GenieMessage => ({
    id: "a",
    role: "assistant",
    parts: [...tools.map(tool), { type: "text", text: "Butter Chicken or Kathi Rolls!" }],
  });

  it("counts a reply that searched or showed a menu", () => {
    expect(showedOptionsLastTurn(reply("search_restaurants"))).toBe(true);
    expect(showedOptionsLastTurn(reply("get_menu"))).toBe(true);
  });

  it("does not count a finished order, a reply without tools, or no reply", () => {
    expect(showedOptionsLastTurn(reply("search_restaurants", "place_order"))).toBe(false);
    expect(showedOptionsLastTurn(reply())).toBe(false);
    expect(showedOptionsLastTurn(undefined)).toBe(false);
  });
});

describe("asksForUsual", () => {
  it.each([
    "Order my usual",
    "the usual please",
    "same as always",
    "mera usual bhej do",
    "usual order",
  ])("%s → yes", (text) => expect(asksForUsual(text)).toBe(true));
  it.each([
    "over my usual budget?",
    "something unusual",
    "a usual-looking dosa? no",
    "masala dosa",
  ])("%s → no", (text) => expect(asksForUsual(text)).toBe(false));
});
