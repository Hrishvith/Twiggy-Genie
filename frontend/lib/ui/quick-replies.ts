/**
 * Tappable answers for Genie's clarifying question. Genie's ASK turn offers 2 or 3 options in
 * its text (lib/agent/system-prompt.ts); the agent does not send them as data, so this reads
 * them back out of the text. It is a best guess: when it cannot find clear options it returns
 * nothing and no buttons show, and the user just types. Tapping only sends the option as a
 * normal message, so a wrong guess can never do anything the user could not type.
 *
 * Tried in order:
 *   1. a list:          "- Masala dosa\n- Paneer tikka" (also "1." and keycap numbers "1️⃣")
 *   2. bold words:      "**Masala dosa**, **paneer tikka** or **chaat**?"
 *   3. "A, B or C":     "Would you like dosa, biryani or chaat?" or "...options like dosa,
 *      biryani or chaat." Questions are tried first (last one first), then other sentences,
 *      so a closing "What sounds good?" does not hide the options.
 * Buttons only show on turns the agent marked as a clarifying question (message-list.tsx).
 */
const MAX_OPTIONS = 3;
const MAX_LENGTH = 40;
/** "to go for", "to try" ...: the verb before an option, as in "would you like to go for X". */
const LEADING_VERB = /^(?:to\s+)?(?:go\s+for|have|try|order|get)\s+/i;
/** Joining and describing words in front of a dish name: "or maybe some comforting ...". */
const FILLER =
  /^(?:(?:or|and|maybe|perhaps|some|a|an|the|nice|tasty|delicious|yummy|warm|hot|cheesy|comforting|rich|spicy|light|hearty|creamy|crispy|classic|fresh)\s+)+/i;

export function clarifyOptions(text: string): string[] {
  const fromList = [...text.matchAll(/^\s*(?:[-*•]|\d+[.)]|\d\uFE0F?\u20E3)\s*(.+)$/gm)].map(
    (m) => m[1] ?? "",
  );
  if (fromList.length >= 2) return tidy(fromList);

  const fromBold = [...text.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1] ?? "");
  if (fromBold.length >= 2) return tidy(fromBold);

  const sentences = text.split(/(?<=[.!?])\s+/).reverse();
  const questions = sentences.filter((s) => s.trim().endsWith("?"));
  const others = sentences.filter((s) => !s.trim().endsWith("?"));
  for (const sentence of [...questions, ...others]) {
    const choice = sentence.match(/(?:like|prefer|want|fancy|try|about)\s+(.+?)[.?!]?\s*$/i)?.[1];
    if (choice && / or /i.test(choice)) {
      const options = tidy(choice.split(/,\s*|\s+or\s+/i));
      if (options.length) return options;
    }
  }
  return [];
}

/** Cleans each option, shortens or drops ones too long to be a button, keeps 2 or 3. */
function tidy(raw: string[]): string[] {
  const options = raw
    .map((o) =>
      o
        .replace(/\*\*/g, "")
        .split(/\s[-–—:(]\s?/)[0]!
        .replace(LEADING_VERB, "")
        .replace(FILLER, "")
        .replace(/[.,;!?]+$/, "")
        .trim(),
    )
    // Too long for a button: keep the dish and drop its side ("Paneer Butter Masala with Jeera Rice").
    .map((o) => (o.length > MAX_LENGTH ? o.split(/\s+with\s+/i)[0]! : o))
    .filter((o) => o.length > 1 && o.length <= MAX_LENGTH);
  const unique = [...new Set(options.map((o) => o.charAt(0).toUpperCase() + o.slice(1)))];
  return unique.length >= 2 ? unique.slice(0, MAX_OPTIONS) : [];
}
