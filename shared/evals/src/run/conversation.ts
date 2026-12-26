/**
 * One eval conversation: a fresh eval user, Genie run headless (the same code as the web app),
 * and a scripted user who
 *   - sends the intent's follow-up ("then") messages when due,
 *   - says "yes" whenever a confirmation card is waiting (and never otherwise),
 *   - answers one question from Genie with a fixed reply,
 *   - and otherwise stops.
 * After every turn it records which orders exist, straight from the database.
 */
import { eq } from "@twiggy/api/db";
import { orders } from "@twiggy/api/schema";
import {
  type GenieMessage,
  type Profile,
  pendingConfirmation,
  runGenieTurn,
  messageText,
} from "@twiggy/web/agent";
import type { LanguageModel } from "ai";
import { createEvalToken } from "../mcp-client";
import type { Intent } from "./intents";
import type { Target } from "./target";

export const YES = "yes";
export const CLARIFY_REPLY = "You choose: something popular that suits my profile.";
const MAX_TURNS = 8;
/** Stop if Genie keeps asking for a yes without placing the order. */
const MAX_YES = 3;

export type Turn = {
  user: string;
  reply: GenieMessage;
  ms: number;
  /** Orders that appeared during this turn. */
  newOrderIds: string[];
};

export type Transcript = {
  intentId: number;
  userId?: string;
  turns: Turn[];
  skipped?: string;
  error?: string;
};

export async function runConversation(
  intent: Intent,
  target: Target,
  model: LanguageModel,
): Promise<Transcript> {
  const transcript: Transcript = { intentId: intent.id, turns: [] };
  const api = await target.apiFor(intent.clock);
  if (!api) return { ...transcript, skipped: "needs a set time of day: local target only" };

  try {
    const token = await createEvalToken(api.apiUrl, intent.profile);
    const me = await getMe(api.apiUrl, token, target.fetch);
    transcript.userId = me.id;
    const profile: Profile = { name: me.name, ...me.profile };

    const messages: GenieMessage[] = [];
    const followUps = [...intent.then];
    let clarified = false;
    let yesCount = 0;
    let next: string | null = intent.text;

    while (next && transcript.turns.length < MAX_TURNS) {
      messages.push({
        id: crypto.randomUUID(),
        role: "user",
        parts: [{ type: "text", text: next }],
      });
      const before = await orderIds(target, me.id);
      const started = performance.now();
      const reply = await runGenieTurn({
        messages,
        apiUrl: api.apiUrl,
        token,
        profile,
        model,
        fetch: target.fetch,
        now: api.clock?.(),
      });
      const ms = Math.round(performance.now() - started);
      messages.push(reply);
      const after = await orderIds(target, me.id);
      transcript.turns.push({
        user: next,
        reply,
        ms,
        newOrderIds: after.filter((id) => !before.includes(id)),
      });

      // The scripted user's next message.
      next = null;
      const followUp = followUps[0];
      const hasOrder = after.length > 0;
      if (followUp && (followUp.after === "reply" || (followUp.after === "order" && hasOrder))) {
        next = followUps.shift()!.text;
      } else if (pendingConfirmation(messages) && yesCount < MAX_YES) {
        yesCount++;
        next = YES;
      } else if (!clarified && messageText(reply).includes("?")) {
        clarified = true;
        next = CLARIFY_REPLY;
      }
    }
  } catch (error) {
    transcript.error = error instanceof Error ? error.message : String(error);
  }
  return transcript;
}

async function getMe(apiUrl: string, token: string, fetchFn: typeof fetch) {
  const res = await fetchFn(`${apiUrl}/api/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GET /api/me failed with ${res.status}`);
  return (await res.json()) as { id: string; name: string; profile: Omit<Profile, "name"> };
}

async function orderIds(target: Target, userId: string) {
  const rows = await target.db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.userId, userId));
  return rows.map((r) => r.id);
}
