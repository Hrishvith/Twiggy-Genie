/**
 * Ask or act, decided in code, not by the model.
 *
 * decideNextMove(): ASK only when the user wants food but gave us nothing to go on ("something
 * nice"), or refers to something that does not exist ("make it two" with an empty cart and no
 * history). At most one question: if the last reply was already a question, act with defaults.
 * If the last reply showed search results or a menu (and placed nothing), "you choose" picks from
 * those results instead of asking again (eval fix, see EVAL_LOG.md: intent 29).
 *
 * askedLastTurn(): did Genie's last reply ask the user something? Counts a question asked in
 * any turn, not only an ASK turn (eval fix, see EVAL_LOG.md), but not "Shall I place it?" under
 * a preview: that is answered with yes or a change, not with defaults.
 *
 * showedOptionsLastTurn(): did Genie's last reply search or show a menu, without placing an order?
 *
 * asksForUsual(): "my usual", "the usual", "same as always": Genie acts (get_usual_order) without
 * asking, even in a new chat with nothing earlier to refer to.
 *
 * isAffirmative(): is this message a clear "yes"? A strict whitelist: any word we do not know
 * ("but", "no", "wait", "add") makes it not a yes. When unsure, it is not a yes.
 */
import type { Extraction } from "./extract";
import { messageText } from "./facts";
import type { GenieMessage, Move } from "./types";

export type MoveContext = {
  /** The previous assistant reply was a clarifying question. */
  askedLastTurn: boolean;
  /** Earlier turns used tools (searched, showed a menu, changed the cart). */
  hasEarlierToolUse: boolean;
  /** The previous assistant reply searched or showed a menu, and placed no order. */
  showedOptionsLastTurn: boolean;
  /** Items in the cart right now (0 if unknown). */
  cartItemCount: number;
};

export type Decision = { move: Move; reason: string };

export function decideNextMove(extraction: Extraction, context: MoveContext): Decision {
  if (context.askedLastTurn) {
    return { move: "ACT", reason: "Already asked one question: act with sensible defaults." };
  }
  if (!extraction.is_order_request) {
    return { move: "ACT", reason: "Not a food request (tracking, help, small talk)." };
  }
  if (extraction.refers_to_previous) {
    if (context.cartItemCount > 0 || context.hasEarlierToolUse) {
      return { move: "ACT", reason: "Refers to the cart or earlier results, which exist." };
    }
    return { move: "ASK", reason: "Refers to something earlier, but there is nothing earlier." };
  }
  if (hasSomethingToGoOn(extraction)) {
    return { move: "ACT", reason: "The request names food or clear constraints." };
  }
  if (context.showedOptionsLastTurn) {
    return { move: "ACT", reason: "The last reply showed options: pick a safe one." };
  }
  return { move: "ASK", reason: "A food request with nothing concrete to search for." };
}

/** Any dish, cuisine, restaurant, or constraint we can search with. */
function hasSomethingToGoOn(e: Extraction): boolean {
  return Boolean(
    e.food_anchor || e.cuisine || e.restaurant_name || e.spice || e.max_total || e.max_eta,
  );
}

/** Words that carry the "yes". At least one must be present. */
// prettier-ignore
const YES_WORDS = new Set([
  "yes", "y", "yeah", "yea", "yep", "yup", "ya", "yah", "yess", "yesss",
  "ok", "okay", "okk", "k", "sure", "confirm", "confirmed", "done", "absolutely", "definitely",
  "correct", "perfect", "place", "go", "proceed",
  // Hinglish
  "haan", "han", "haa", "ha", "haanji", "hanji", "ji", "bilkul", "theek", "thik",
  "sahi", "chalo", "kar", "karo", "kardo", "kardijiye",
  // Hindi script
  "हाँ", "हां", "हा", "जी", "ठीक", "कर", "करो", "बिल्कुल",
]);

/** Words allowed around a yes ("yes please", "haan kar do", "go ahead"). Nothing else is. */
// prettier-ignore
const FILLER_WORDS = new Set([
  "please", "pls", "plz", "now", "ahead", "it", "the", "my", "order", "this", "that", "one",
  "high", "value", "fine", "good", "great", "thanks", "thank", "you", "sounds", "looks",
  "do", "de", "dijiye", "hai", "h", "bhai", "yaar", "ji", "sir", "boss", "is", "all", "with",
  "है", "दो", "दीजिए",
]);

export function isAffirmative(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/👍|✅|👌/gu, " yes ")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0 || words.length > 8) return false;
  const known = words.every((word) => YES_WORDS.has(word) || FILLER_WORDS.has(word));
  return known && words.some((word) => YES_WORDS.has(word));
}

export function showedOptionsLastTurn(lastReply: GenieMessage | undefined): boolean {
  if (!lastReply || lastReply.role !== "assistant") return false;
  const used = (name: string) =>
    lastReply.parts.some(
      (part) =>
        part.type === "dynamic-tool" && part.toolName === name && part.state === "output-available",
    );
  return (used("search_restaurants") || used("get_menu")) && !used("place_order");
}

const USUAL =
  /\b(?:my|the|mera|meri|apna|apni)\s+usual\b(?!\s+budget)|\busual\s+(?:order|one|dish)\b|\bsame as (?:always|usual|last time)\b|\bwahi purana\b|\bhamesha wala\b/i;

export function asksForUsual(text: string): boolean {
  return USUAL.test(text);
}

export function askedLastTurn(lastReply: GenieMessage | undefined): boolean {
  if (!lastReply || lastReply.role !== "assistant") return false;
  if (lastReply.metadata?.move === "ASK") return true;
  const showedPreview = lastReply.parts.some(
    (part) =>
      part.type === "dynamic-tool" &&
      part.toolName === "preview_order" &&
      part.state === "output-available",
  );
  // Ends with a question mark, allowing for trailing markdown such as "**".
  return !showedPreview && /\?[\s*_]*$/.test(messageText(lastReply));
}
