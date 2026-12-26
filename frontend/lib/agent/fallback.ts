/**
 * Makes sure a Genie reply always has words.
 *
 * The model's last step gets no tools and is told to answer (step-plan.ts), but Gemini can still
 * return nothing (EVAL_LOG: intents 34 and 50). Then the user would see a blank reply. Here, if a
 * reply's stream ends without any text, we add one short message that says what actually happened
 * in this turn. It only adds words: it never calls a tool, changes the cart or places an order.
 */
import type { ToolSet, TextStreamPart } from "ai";
import type { ToolEvent } from "./facts";
import { lastCartChange } from "./step-plan";

/** An honest fallback, based on the last cart or order change in this turn. */
export function fallbackReply(turnEvents: ToolEvent[]): string {
  const last = lastCartChange(turnEvents);
  if (last?.name === "preview_order") {
    return "Your order preview is above. Say yes to place it, or tell me what to change.";
  }
  if (last?.name === "place_order") {
    return "Your order is placed. You can follow it in the tracker above.";
  }
  // After an add or a change, say what the server says is in the cart (EVAL_LOG: intent 5).
  const cart = cartOf(last);
  if (cart && cart.items.length > 0) {
    const shown = cart.items.slice(0, 3).map((i) => `${i.quantity} × ${i.name}`);
    const more = cart.items.length > 3 ? ` and ${cart.items.length - 3} more` : "";
    return `Your cart now has ${shown.join(", ")}${more} (₹${cart.total} total). Shall I show you the order preview?`;
  }
  return "I couldn't settle on a good match this time. Tell me a dish or a cuisine and I'll try again.";
}

type CartSummary = { items: { name: string; quantity: number }[]; total: number };

/** The cart a cart tool returned, if it has the fields the message needs. */
function cartOf(event: ToolEvent | undefined): CartSummary | undefined {
  const cart = (event?.result as { cart?: Partial<CartSummary> } | undefined)?.cart;
  if (!Array.isArray(cart?.items) || typeof cart.total !== "number") return undefined;
  return { items: cart.items, total: cart.total };
}

/** Passes the stream through; if it reaches its end with no text, adds `reply()` before the end. */
export function withFallbackText<TOOLS extends ToolSet>(
  stream: ReadableStream<TextStreamPart<TOOLS>>,
  reply: () => string,
): ReadableStream<TextStreamPart<TOOLS>> {
  let hasText = false;
  return stream.pipeThrough(
    new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(part, controller) {
        if (part.type === "text-delta" && part.text.trim()) hasText = true;
        if (part.type === "finish" && !hasText) {
          const id = "genie-fallback";
          controller.enqueue({ type: "text-start", id });
          controller.enqueue({ type: "text-delta", id, text: reply() });
          controller.enqueue({ type: "text-end", id });
        }
        controller.enqueue(part);
      },
    }),
  );
}
