/**
 * Makes sure a Genie reply always has words.
 *
 * The model's last step gets no tools and is told to answer (genie.ts), but Gemini can still
 * return nothing (EVAL_LOG: intents 34 and 50). Then the user would see a blank reply. Here, if a
 * reply's stream ends without any text, we add one short message that says what actually happened
 * in this turn. It only adds words: it never calls a tool, changes the cart or places an order.
 */
import type { ToolSet, TextStreamPart } from "ai";
import type { ToolEvent } from "./facts";

/** Added to the instructions of the last step, which has no tools. */
export const LAST_STEP_INSTRUCTION =
  "You have no tools left in this reply. Answer the user now in words: say what you found and what they can do next.";

/** Tools that change the cart or the order; the last one that worked decides the message. */
const CART_TOOLS = [
  "add_to_cart",
  "update_cart_item",
  "clear_cart",
  "preview_order",
  "place_order",
];

/** An honest fallback, based on the last cart or order change in this turn. */
export function fallbackReply(turnEvents: ToolEvent[]): string {
  const last = turnEvents.findLast((e) => e.ok && CART_TOOLS.includes(e.name));
  if (last?.name === "preview_order") {
    return "Your order preview is above. Say yes to place it, or tell me what to change.";
  }
  if (last?.name === "place_order") {
    return "Your order is placed. You can follow it in the tracker above.";
  }
  return "I couldn't settle on a good match this time. Tell me a dish or a cuisine and I'll try again.";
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
