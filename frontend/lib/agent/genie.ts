/**
 * One Genie turn, from the chat history to a streamed reply. Used by the web route (/genie) and
 * by the evals (headless.ts), so both run exactly the same agent.
 *
 *   1. Connect an MCP client to our own /mcp with the user's token: the same tools any outside
 *      assistant gets.
 *   2. Decide ASK or ACT in code (extract.ts + policy.ts). ASK gets no tools at all, so a
 *      clarifying turn can never change the cart; one read-only search first gives it real,
 *      safe, open options to offer (ask-options.ts).
 *   3. Stream the model's reply with multi-step tool calls. Every tool is wrapped:
 *        - place_order passes through the gate (gate.ts) first;
 *        - preview_order gets the price cap the user stated, so "under 300" is enforced by the
 *          server even if the model forgets to pass it, and a cap the user never wrote (such
 *          as the profile's usual budget, which only warns) is dropped (previewCap);
 *        - each call's duration is sent to the trace panel;
 *        - optional fields may be null for the model, and nulls are dropped before the call
 *          (nullable-options.ts), because gpt-oss on Groq sends null for unused options.
 *   4. Before each step, step-plan.ts may take tools away (after a preview, after enough
 *      searches, on the last step) so the model cannot loop; if the reply still has no words,
 *      fallback.ts adds an honest one.
 */
import { createMCPClient } from "@ai-sdk/mcp";
import {
  asSchema,
  convertToModelMessages,
  jsonSchema,
  createUIMessageStream,
  isStepCount,
  type JSONSchema7,
  type LanguageModel,
  streamText,
  type Tool,
  type ToolExecutionOptions,
  toUIMessageStream,
  type UIMessageStreamWriter,
} from "ai";
import { type AskOption, askOptionsFrom } from "./ask-options";
import { type Extraction, extractIntent } from "./extract";
import {
  type ConversationEvent,
  conversationEvents,
  isTool,
  messageText,
  type ToolEvent,
  toolEvent,
} from "./facts";
import { fallbackReply, withFallbackText } from "./fallback";
import { allowNullOptions, dropNulls } from "./nullable-options";
import { checkPlaceOrder, gateRefusal, type PlaceOrderArgs } from "./gate";
import {
  askedLastTurn,
  asksForUsual,
  type Decision,
  decideNextMove,
  isAffirmative,
  showedOptionsLastTurn,
} from "./policy";
import type { Weather } from "./moment";
import { MAX_STEPS, planStep } from "./step-plan";
import { genieInstructions } from "./system-prompt";
import type { GenieMessage, Profile, TokenUsage } from "./types";

export { MAX_STEPS } from "./step-plan";
/** Older messages are dropped to keep the prompt small. */
const HISTORY_LIMIT = 40;

export type GenieTurn = {
  messages: GenieMessage[];
  apiUrl: string;
  token: string;
  profile: Profile;
  model: LanguageModel;
  /** Only the evals pass this (to reach a local test server); the web app uses the default. */
  fetch?: typeof globalThis.fetch;
  now?: Date;
  /** Current weather for suggestions (lib/agent/moment.ts). Left out in tests: no weather hint. */
  weather?: () => Promise<Weather | null>;
};

type McpTools = Record<string, Tool>;
type Writer = UIMessageStreamWriter<GenieMessage>;

export function genieStream(turn: GenieTurn) {
  return createUIMessageStream<GenieMessage>({
    originalMessages: turn.messages,
    execute: ({ writer }) => runTurn(turn, writer),
    onError: (error) => {
      console.error("Genie turn failed:", error);
      return "Sorry, something went wrong on my side. Please try again.";
    },
  });
}

async function runTurn(turn: GenieTurn, writer: Writer) {
  const mcp = await createMCPClient({
    transport: {
      type: "http",
      url: `${turn.apiUrl}/mcp`,
      headers: { Authorization: `Bearer ${turn.token}` },
      fetch: turn.fetch,
    },
  });
  try {
    const mcpTools = (await mcp.tools()) as McpTools;
    const history = turn.messages.slice(-HISTORY_LIMIT);
    const events = conversationEvents(history);
    const asked = askedLastTurn(lastAssistant(history));
    const showedOptions = showedOptionsLastTurn(lastAssistant(history));
    const { decision, extraction, extractionUsage } = await decide(
      turn,
      history,
      events,
      asked,
      showedOptions,
      mcpTools,
    );

    const weather = turn.weather ? await turn.weather() : null;
    const turnEvents: ToolEvent[] = [];
    const tools =
      decision.move === "ASK"
        ? {}
        : guardTools(mcpTools, {
            events,
            turnEvents,
            writer,
            priceCap: statedPriceCap(history, extraction),
            userNumbers: numbersUserWrote(history),
          });
    const askOptions = decision.move === "ASK" ? await findAskOptions(mcpTools) : [];
    const instructions = genieInstructions(
      turn.profile,
      decision,
      turn.now ?? new Date(),
      asked,
      weather,
      askOptions,
    );

    const result = streamText({
      model: turn.model,
      instructions,
      messages: await convertToModelMessages(history, {
        tools: mcpTools,
        ignoreIncompleteToolCalls: true,
      }),
      tools,
      stopWhen: isStepCount(MAX_STEPS),
      // Takes tools away once the model should answer (EVAL_LOG: intents 34 and 50).
      prepareStep: ({ stepNumber }) => {
        const plan = planStep(stepNumber, turnEvents, Object.keys(tools));
        if (!plan.instruction) return {};
        return {
          activeTools: plan.activeTools,
          instructions: `${instructions}\n${plan.instruction}`,
        };
      },
    });

    writer.merge(
      toUIMessageStream({
        stream: withFallbackText(result.stream, () => fallbackReply(turnEvents)),
        messageMetadata: ({ part }) => {
          if (part.type === "start") {
            return { move: decision.move, reason: decision.reason, extraction };
          }
          if (part.type === "finish") {
            return {
              usage: {
                inputTokens: (part.totalUsage.inputTokens ?? 0) + extractionUsage.inputTokens,
                outputTokens: (part.totalUsage.outputTokens ?? 0) + extractionUsage.outputTokens,
              },
            };
          }
        },
      }),
    );
    // Keep the MCP connection open until the reply has finished streaming.
    await Promise.resolve(result.finishReason).catch(() => undefined);
  } finally {
    await mcp.close();
  }
}

async function decide(
  turn: GenieTurn,
  history: GenieMessage[],
  events: ConversationEvent[],
  asked: boolean,
  showedOptions: boolean,
  tools: McpTools,
): Promise<{ decision: Decision; extraction: Extraction | null; extractionUsage: TokenUsage }> {
  const noUsage = { inputTokens: 0, outputTokens: 0 };
  const last = history.at(-1);
  if (last?.role === "user" && isAffirmative(messageText(last))) {
    return {
      decision: { move: "ACT", reason: "The user said yes." },
      extraction: null,
      extractionUsage: noUsage,
    };
  }
  if (last?.role === "user" && asksForUsual(messageText(last))) {
    return {
      decision: { move: "ACT", reason: "Asks for their usual: get_usual_order." },
      extraction: null,
      extractionUsage: noUsage,
    };
  }
  let extraction: Extraction;
  let extractionUsage: TokenUsage;
  try {
    const result = await extractIntent(turn.model, history);
    extraction = result.extraction;
    extractionUsage = {
      inputTokens: result.usage.inputTokens ?? 0,
      outputTokens: result.usage.outputTokens ?? 0,
    };
  } catch (error) {
    console.error("Intent extraction failed:", error);
    return {
      decision: { move: "ACT", reason: "Could not read the request; the model answers." },
      extraction: null,
      extractionUsage: noUsage,
    };
  }
  const hasEarlierToolUse = events.some((e) => e.kind === "tool");
  // Only look at the server cart when it matters: "make it two" with no history in this chat.
  const cartItemCount =
    extraction.refers_to_previous && !hasEarlierToolUse ? await countCartItems(tools) : 0;
  return {
    decision: decideNextMove(extraction, {
      askedLastTurn: asked,
      showedOptionsLastTurn: showedOptions,
      hasEarlierToolUse,
      cartItemCount,
    }),
    extraction,
    extractionUsage,
  };
}

async function countCartItems(tools: McpTools): Promise<number> {
  const output = await tools.view_cart?.execute?.({}, precheckOptions());
  const cart = (output as { structuredContent?: { cart?: { items?: unknown[] } } })
    ?.structuredContent?.cart;
  return cart?.items?.length ?? 0;
}

/** Real food to offer in a clarifying question: one read-only search (ask-options.ts). */
async function findAskOptions(tools: McpTools): Promise<AskOption[]> {
  try {
    const output = await tools.search_restaurants?.execute?.({ limit: 10 }, precheckOptions());
    return askOptionsFrom((output as { structuredContent?: unknown })?.structuredContent);
  } catch (error) {
    console.error("Search for clarifying options failed:", error);
    return []; // the prompt then asks about cuisines without naming dishes
  }
}

function precheckOptions(): ToolExecutionOptions<never> {
  return { toolCallId: "genie-precheck", messages: [] } as unknown as ToolExecutionOptions<never>;
}

type GuardContext = {
  /** What happened in earlier turns. */
  events: ConversationEvent[];
  /** Tool runs in this reply, in order. */
  turnEvents: ToolEvent[];
  writer: Writer;
  priceCap: number | null;
  /** Numbers the user typed for the current order (see previewCap). */
  userNumbers: Set<number>;
};

function guardTools(tools: McpTools, context: GuardContext): McpTools {
  const guarded: McpTools = {};
  for (const [name, tool] of Object.entries(tools)) {
    guarded[name] = {
      ...tool,
      // Optional fields may be null for the model; the nulls are dropped below (nullable-options.ts).
      inputSchema: jsonSchema(
        async () =>
          allowNullOptions((await asSchema(tool.inputSchema).jsonSchema) as never) as JSONSchema7,
      ),
      execute: async (raw: unknown, options: ToolExecutionOptions<never>) => {
        const input = dropNulls(raw);
        const started = Date.now();
        const output = await runGuarded(name, tool, input, options, context);
        context.turnEvents.push(toolEvent(name, input, output));
        context.writer.write({
          type: "data-tool-timing",
          id: `timing-${options.toolCallId}`,
          data: { toolCallId: options.toolCallId, ms: Date.now() - started },
        });
        return output;
      },
    } as Tool;
  }
  return guarded;
}

async function runGuarded(
  name: string,
  tool: Tool,
  input: unknown,
  options: ToolExecutionOptions<never>,
  context: GuardContext,
): Promise<unknown> {
  const execute = tool.execute!;
  if (name === "place_order") {
    const allEvents = [...context.events, ...context.turnEvents];
    const decision = checkPlaceOrder(allEvents, input as PlaceOrderArgs);
    return decision.allow ? execute(decision.args, options) : gateRefusal(decision);
  }
  if (name === "preview_order") {
    const { max_total: asked, ...rest } = input as { max_total?: number };
    const max_total = previewCap(asked, context.priceCap, context.userNumbers);
    return execute(max_total === undefined ? rest : { ...rest, max_total }, options);
  }
  return execute(input, options);
}

/**
 * The max_total sent to preview_order. Only a price the user wrote is a cap: the one the
 * extraction found, or a number the model passed that the user typed for this order. Anything
 * else is dropped, above all the profile's usual budget: that one only warns
 * (over_profile_budget) and must never block an order. With two caps the lower one wins.
 */
export function previewCap(
  asked: number | undefined,
  stated: number | null,
  userNumbers: Set<number>,
): number | undefined {
  const typed = asked !== undefined && userNumbers.has(asked) ? asked : null;
  const caps = [stated, typed].filter((n): n is number => n !== null);
  return caps.length > 0 ? Math.min(...caps) : undefined;
}

/** Numbers in the user's messages since the last placed order ("₹1,200" counts as 1200). */
export function numbersUserWrote(history: GenieMessage[]): Set<number> {
  const numbers = new Set<number>();
  for (let i = history.length - 1; i >= 0; i--) {
    const message = history[i]!;
    if (message.role === "assistant") {
      if (conversationEvents([message]).some((e) => isTool(e, "place_order", true))) break;
      continue;
    }
    const text = messageText(message).replace(/(\d),(?=\d)/g, "$1");
    for (const match of text.matchAll(/\d+/g)) numbers.add(Number(match[0]));
  }
  return numbers;
}

/**
 * The price cap the user stated for the current order: from this turn, else the most recent
 * earlier one. An order placed since then ends it ("under 300" was about that order).
 */
export function statedPriceCap(history: GenieMessage[], current: Extraction | null) {
  if (current?.max_total) return current.max_total;
  for (let i = history.length - 1; i >= 0; i--) {
    const message = history[i]!;
    if (message.role !== "assistant") continue;
    if (conversationEvents([message]).some((e) => isTool(e, "place_order", true))) return null;
    const cap = message.metadata?.extraction?.max_total;
    if (cap) return cap;
  }
  return null;
}

function lastAssistant(history: GenieMessage[]) {
  return history.findLast((m) => m.role === "assistant");
}
