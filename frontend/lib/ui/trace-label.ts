/**
 * Plain-language labels for the tool trace: "Searched “masala dosa” · South Indian" instead of
 * raw JSON. Pure functions over a tool's name, arguments and result, so they are unit tested.
 * traceDetails() gives the plain lines under "Details": no raw JSON is shown to users.
 */
// Same format as rupees() in ./derive, kept here so this file has no imports (easy to unit test).
const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

type Data = Record<string, unknown>;
type Item = { dish_id?: string; name?: string; quantity?: number };

export type TraceLabel = {
  /** What the tool was asked to do, e.g. "Add 2 × Masala Dosa". */
  action: string;
  /** What came back, e.g. "Cart: 1 item · ₹272". Absent while running or on error. */
  outcome?: string;
};

const asData = (value: unknown): Data =>
  value && typeof value === "object" ? (value as Data) : {};

/** "OUT_FOR_DELIVERY" → "out for delivery". */
const statusWords = (status: unknown) => String(status).toLowerCase().replaceAll("_", " ");

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Masala Dosa" for a dish id, from any item list in the result; else the id itself. */
function dishName(id: unknown, ...lists: unknown[]): string {
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    const found = (list as Item[]).find((item) => item.dish_id === id);
    if (found?.name) return found.name;
  }
  return String(id ?? "a dish");
}

function cartOutcome(output: Data): string | undefined {
  const cart = asData(output.cart);
  if (!Array.isArray(cart.items)) return undefined;
  const items = cart.items as Item[];
  if (items.length === 0) return "Cart is empty";
  const count = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  return `Cart: ${plural(count, "item")} · ${rupees(Number(cart.total ?? 0))}`;
}

/** Search filters in words: "veg only", "under ₹300", "spice ≤ 2". */
function searchFilters(input: Data): string[] {
  const words: string[] = [];
  if (input.cuisine) words.push(String(input.cuisine));
  if (input.veg_only) words.push("veg only");
  if (input.max_price !== undefined) words.push(`under ${rupees(Number(input.max_price))}`);
  if (input.min_rating !== undefined) words.push(`rating ${input.min_rating}+`);
  if (input.max_eta_minutes !== undefined) words.push(`within ${input.max_eta_minutes} min`);
  if (input.spice_max !== undefined) words.push(`spice ≤ ${input.spice_max}`);
  if (input.spice_min !== undefined) words.push(`spice ≥ ${input.spice_min}`);
  if (input.open_now === false) words.push("incl. closed");
  return words;
}

/**
 * A refusal in plain words, for the line under the card. Genie's own confirmation gate holds
 * place_order until the user says yes: that is the safety rule working, not a failure.
 */
const HELD_BY_GENIE: Record<string, string> = {
  USER_HAS_NOT_CONFIRMED: "Held until you say yes: Genie never orders without it",
  NO_PREVIEW_SHOWN: "Held: no order preview was shown yet",
  NOT_THE_LATEST_PREVIEW: "Held: that was an older preview, not the latest one",
  CART_CHANGED_SINCE_PREVIEW: "Held: the cart changed after the preview",
};

const REFUSED_BY_SERVER: Record<string, string> = {
  DIET_CONFLICT: "Refused: doesn't fit your diet",
  ALLERGEN_CONFLICT: "Refused: contains something you're allergic to",
  RESTAURANT_CLOSED: "Refused: the restaurant is closed",
  RESTAURANT_MISMATCH: "Refused: the cart has dishes from another restaurant",
  OVER_MAX_TOTAL: "Refused: over the price limit you gave",
  HIGH_VALUE_CONFIRMATION_REQUIRED: "Over ₹2,000: needs a second yes",
  CONFIRMATION_EXPIRED: "The preview expired: needs a fresh one",
  CONFIRMATION_NOT_FOUND: "Unknown preview: needs a fresh one",
  PREVIEW_STALE: "The cart changed: needs a fresh preview",
  CART_EMPTY: "The cart is empty",
  NOT_IN_CART: "That dish isn't in the cart",
  QUANTITY_LIMIT: "Too many: at most 20 of a dish",
  CANCEL_NOT_ALLOWED: "Too late to cancel: it's already being prepared",
  NOT_FOUND: "Not found",
};

/** The refusal sentence: our wording for known codes, else the server's own message. */
export function refusalText(code: string, message: string): string {
  return HELD_BY_GENIE[code] ?? REFUSED_BY_SERVER[code] ?? message;
}

export function traceLabel(
  name: string,
  rawInput: unknown,
  rawOutput: unknown,
  /** Dish names seen earlier in the trace (dishNamesFrom), for a removed dish's name. */
  knownNames: Map<string, string> = new Map(),
): TraceLabel {
  const input = asData(rawInput);
  const output = asData(rawOutput);
  const cartItems = asData(output.cart).items;

  switch (name) {
    case "search_restaurants": {
      const what = input.query ? `“${input.query}”` : "restaurants";
      const action = ["Searched " + what, ...searchFilters(input)].join(" · ");
      const found = Array.isArray(output.restaurants) ? output.restaurants.length : undefined;
      return {
        action,
        outcome: found === undefined ? undefined : `Found ${plural(found, "restaurant")}`,
      };
    }
    case "get_menu": {
      const restaurant = asData(output.restaurant);
      const dishes = Array.isArray(output.dishes) ? (output.dishes as Data[]) : undefined;
      const safe = dishes?.filter((d) => d.safe_for_you).length;
      return {
        action: `Opened the menu of ${restaurant.name ?? input.restaurant_id}`,
        outcome: dishes ? `${plural(dishes.length, "dish")}, ${safe} safe for you` : undefined,
      };
    }
    case "add_to_cart":
      return {
        action: `Add ${input.quantity ?? 1} × ${dishName(input.dish_id, cartItems)}${input.replace_cart ? " (new cart)" : ""}`,
        outcome: cartOutcome(output),
      };
    case "update_cart_item": {
      const dish = knownNames.get(String(input.dish_id)) ?? dishName(input.dish_id, cartItems);
      return {
        action: input.quantity === 0 ? `Remove ${dish}` : `Change ${dish} to ${input.quantity}`,
        outcome: cartOutcome(output),
      };
    }
    case "view_cart":
      return { action: "Checked the cart", outcome: cartOutcome(output) };
    case "clear_cart":
      return { action: "Emptied the cart", outcome: cartOutcome(output) };
    case "preview_order": {
      const cap = input.max_total !== undefined ? ` (cap ${rupees(Number(input.max_total))})` : "";
      const total = output.total;
      return {
        action: `Prepared the order preview${cap}`,
        outcome:
          total === undefined
            ? undefined
            : [
                `${rupees(Number(total))} · about ${output.eta_minutes} min`,
                output.requires_high_value_confirmation ? "needs a second yes (over ₹2,000)" : "",
                output.over_profile_budget ? "over your usual budget" : "",
              ]
                .filter(Boolean)
                .join(" · "),
      };
    }
    case "place_order":
      return {
        action: `Place the order${input.high_value_confirmed ? " (high value confirmed)" : ""}`,
        outcome: output.order_id
          ? output.already_placed
            ? "Already placed: same order, no duplicate"
            : `Order placed · arrives in about ${output.eta_minutes} min`
          : undefined,
      };
    case "track_order":
      return {
        action: "Checked the order status",
        outcome: output.status
          ? `${statusWords(output.status)} · about ${output.eta_remaining_minutes} min left`
          : undefined,
      };
    case "cancel_order":
      return {
        action: "Cancel the order",
        outcome: output.status ? `Order ${statusWords(output.status)}` : undefined,
      };
    case "get_usual_order":
      return {
        action: "Looked up your usual order",
        outcome: output.usual
          ? `${asData(asData(output.usual).dish).name} from ${asData(asData(output.usual).restaurant).name}`
          : output.reason !== undefined
            ? "No usual order to repeat"
            : undefined,
      };
    default:
      return { action: name };
  }
}

const shortId = (id: unknown) => String(id).slice(0, 8);

function itemLines(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return (items as (Item & { line_total?: number })[]).map(
    (item) =>
      `${item.quantity} × ${item.name}${item.line_total !== undefined ? ` · ${rupees(item.line_total)}` : ""}`,
  );
}

/**
 * The lines shown under "Details": the useful facts of a tool result in plain words (which
 * restaurants were found, what is in the cart, the order facts), never raw JSON. Empty means
 * the card has no Details link.
 */
export function traceDetails(
  name: string,
  rawOutput: unknown,
  error?: { code: string; hint?: string },
): string[] {
  if (error) return error.hint ? [`Next step: ${error.hint}`] : [];
  const output = asData(rawOutput);

  switch (name) {
    case "search_restaurants": {
      const lines = (Array.isArray(output.restaurants) ? (output.restaurants as Data[]) : [])
        .slice(0, 5)
        .map((r) => `${r.name} · ${r.cuisine} · ★${r.rating} · about ${r.eta_minutes} min`);
      const hidden = asData(output.hidden_matches);
      const left = [
        Number(hidden.by_diet) ? `${hidden.by_diet} not for your diet` : "",
        Number(hidden.by_allergens) ? `${hidden.by_allergens} with your allergens` : "",
        Number(hidden.closed_restaurants)
          ? `${plural(Number(hidden.closed_restaurants), "closed restaurant")}`
          : "",
      ].filter(Boolean);
      if (left.length) lines.push(`Left out for you: ${left.join(", ")}`);
      return lines;
    }
    case "get_menu": {
      const dishes = Array.isArray(output.dishes) ? (output.dishes as Data[]) : [];
      const unsafe = dishes.filter((d) => !d.safe_for_you).length;
      return dishes.length
        ? [
            `${restaurantLine(output.restaurant)}`,
            unsafe
              ? `${plural(unsafe, "dish")} marked not safe for you`
              : "Every dish is safe for you",
          ]
        : [];
    }
    case "add_to_cart":
    case "update_cart_item":
    case "view_cart":
    case "clear_cart": {
      const cart = asData(output.cart);
      const lines = itemLines(cart.items);
      if (lines.length) lines.push(`Total ${rupees(Number(cart.total ?? 0))}`);
      if (Array.isArray(cart.warnings)) lines.push(...(cart.warnings as string[]));
      return lines;
    }
    case "preview_order": {
      if (output.total === undefined) return [];
      return [
        ...itemLines(output.items),
        `Total ${rupees(Number(output.total))}`,
        `Deliver to ${asData(output.address).line}`,
        "Valid for 5 minutes, and only for this exact cart",
      ];
    }
    case "place_order":
    case "cancel_order":
      return output.order_id
        ? [`Order ${shortId(output.order_id)} · ${statusWords(output.status)}`]
        : [];
    case "track_order": {
      const timeline = Array.isArray(output.timeline) ? (output.timeline as Data[]) : [];
      return timeline.filter((step) => step.reached).map((step) => `✓ ${statusWords(step.status)}`);
    }
    case "get_usual_order":
      return typeof output.reason === "string" ? [output.reason] : [];
    default:
      return [];
  }
}

function restaurantLine(value: unknown): string {
  const r = asData(value);
  return `${r.name} · ${r.cuisine} · ★${r.rating}`;
}

/** Argument names that could hold a credential. Never shown, whatever a tool is sent. */
const SECRET_KEY = /token|secret|password|authorization|api[_-]?key|cookie/i;

/**
 * The arguments Genie sent to a tool, as "name: value" lines for the trace ("query: dosa",
 * "max_total: ₹400"). Lists are joined, empty values skipped, anything secret-looking left out.
 */
export function traceArguments(input: unknown): string[] {
  if (!input || typeof input !== "object") return [];
  return Object.entries(input as Record<string, unknown>)
    .filter(([key, value]) => !SECRET_KEY.test(key) && value !== undefined && value !== null)
    .filter(([, value]) => !(Array.isArray(value) && value.length === 0) && value !== "")
    .map(([key, value]) => `${key}: ${argumentValue(key, value)}`);
}

function argumentValue(key: string, value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "number" && /price|total|budget/.test(key)) return rupees(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * dish id → name from every result so far: search results, menus and carts. A removed dish is
 * no longer in the cart that update_cart_item returns, so its name has to come from earlier.
 */
export function dishNamesFrom(outputs: unknown[]): Map<string, string> {
  const names = new Map<string, string>();
  const note = (id: unknown, name: unknown) => {
    if (typeof id === "string" && typeof name === "string") names.set(id, name);
  };
  for (const raw of outputs) {
    const output = asData(raw);
    const restaurants = Array.isArray(output.restaurants) ? output.restaurants : [];
    for (const r of restaurants) {
      for (const d of asList(asData(r).top_matching_dishes)) note(d.id, d.name);
    }
    for (const d of asList(output.dishes)) note(d.id, d.name);
    for (const item of asList(asData(output.cart).items)) note(item.dish_id, item.name);
  }
  return names;
}

function asList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}
