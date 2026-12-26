/**
 * Tappable answers for Genie's clarifying question. Genie's ASK turn offers 2 or 3 options in
 * its text (lib/agent/system-prompt.ts); the agent does not send them as data, so this reads
 * them back out of the text. It is a best guess: when it cannot find clear options it returns
 * nothing and no buttons show, and the user just types. Tapping only sends the option as a
 * normal message, so a wrong guess can never do anything the user could not type.
 *
 * Tried in order:
 *   1. a list:          "- Masala dosa\n- Paneer tikka"
 *   2. bold words:      "**Masala dosa**, **paneer tikka** or **chaat**?"
 *   3. "A, B or C?":    "Would you like dosa, biryani or chaat?"
 */
const MAX_OPTIONS = 3;
const MAX_LENGTH = 40;

export function clarifyOptions(text: string): string[] {
  const fromList = [...text.matchAll(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/gm)].map((m) => m[1] ?? "");
  if (fromList.length >= 2) return tidy(fromList);

  const fromBold = [...text.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1] ?? "");
  if (fromBold.length >= 2) return tidy(fromBold);

  const question = text
    .split(/(?<=[.!?])\s+/)
    .reverse()
    .find((s) => s.trim().endsWith("?"));
  const choice = question?.match(/(?:like|prefer|want|fancy|try|about)\s+(.+?)\?\s*$/i)?.[1];
  if (choice && / or /i.test(choice)) return tidy(choice.split(/,\s*|\s+or\s+/i));
  return [];
}

/** Cleans each option, drops ones that are too long to be a button, keeps 2 or 3. */
function tidy(raw: string[]): string[] {
  const options = raw
    .map((o) =>
      o
        .replace(/\*\*/g, "")
        .split(/\s[-–—:(]\s?/)[0]!
        .replace(/^(?:(?:or|and|maybe|perhaps|some|a|an|the)\s+)+/i, "")
        .replace(/[.,;!?]+$/, "")
        .trim(),
    )
    .filter((o) => o.length > 1 && o.length <= MAX_LENGTH);
  const unique = [...new Set(options.map((o) => o.charAt(0).toUpperCase() + o.slice(1)))];
  return unique.length >= 2 ? unique.slice(0, MAX_OPTIONS) : [];
}
