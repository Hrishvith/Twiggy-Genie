/**
 * pnpm eval [--ids 1-40] [--runs 1] [--target local|prod] [--concurrency 1] [--no-readme]
 *
 * For each intent and run: a fresh eval user, a conversation with Genie (scripted user), then a
 * grade from the database. Prints progress, writes evals/results/<timestamp>.json, saves the
 * summary in the eval_runs table, and refreshes the results table in README.md.
 */
import { parseArgs } from "node:util";
import { evalRuns } from "@twiggy/api/schema";
import { chatModel, messageText, modelSettings } from "@twiggy/web/agent";
import type { LanguageModel } from "ai";
import { priceFor } from "../../pricing";
import { runConversation, type Transcript } from "./conversation";
import { loadCatalog, loadFacts } from "./db-facts";
import { type Catalog, grade } from "./grade";
import { type Intent, loadIntents, parseIds } from "./intents";
import { type Result, summarise, updateReadme, writeResults } from "./report";
import { openTarget, type Target } from "./target";
import { providerTrouble, throttle } from "./throttle";

const REPO_ROOT = new URL("../../../../", import.meta.url);
/** Errors that come from the model provider, not from Genie. */
const PROVIDER_FAULT =
  /Genie turn failed|provider refused|high demand|overloaded|quota|rate limit/i;

const { values } = parseArgs({
  options: {
    ids: { type: "string" },
    runs: { type: "string", default: "1" },
    target: { type: "string", default: "local" },
    concurrency: { type: "string", default: "1" },
    "no-readme": { type: "boolean", default: false },
  },
});

const targetName = values.target === "prod" ? "prod" : "local";
const runs = Number(values.runs);
const concurrency = Math.max(1, Number(values.concurrency));
const { provider, modelId } = modelSettings();
const keyName = provider === "groq" ? "GROQ_API_KEY" : "GOOGLE_GENERATIVE_AI_API_KEY";
if (!process.env[keyName]) {
  console.error(`Set ${keyName} (in frontend/.env.local or the environment) to run the evals.`);
  process.exit(1);
}

const wanted = values.ids ? parseIds(values.ids) : null;
const intents = loadIntents(new URL("data/", REPO_ROOT)).filter((i) => !wanted || wanted.has(i.id));
const model = throttle(chatModel());
const target = await openTarget(targetName);
const catalog = await loadCatalog(target.db);
const startedAt = new Date();

console.log(
  `Evaluating ${intents.length} intents × ${runs} run(s) on ${targetName} with ${provider}:${modelId}`,
);

const jobs = intents.flatMap((intent) =>
  Array.from({ length: runs }, (_, i) => ({ intent, run: i + 1 })),
);
const results: Result[] = [];
let nextJob = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (nextJob < jobs.length && !providerTrouble.dailyQuotaUsedUp) {
      const { intent, run } = jobs[nextJob++]!;
      const result = await evaluate(intent, run, target, model, catalog);
      results.push(result);
      console.log(progressLine(result));
    }
  }),
);

results.sort((a, b) => a.intentId - b.intentId || a.run - b.run);
const summary = summarise(results, {
  target: targetName,
  provider,
  modelId,
  runs,
  price: priceFor(provider, modelId),
});
const file = writeResults(REPO_ROOT, summary, results, startedAt);
const relative = decodeURIComponent(file.pathname).split("/evals/results/")[1];
await target.db.insert(evalRuns).values({ startedAt, results: { summary, results } });
if (!values["no-readme"])
  updateReadme(REPO_ROOT, summary, results, intents, `\`evals/results/${relative}\``);
await target.close();

console.log(
  "\n" + JSON.stringify({ ...summary, violations: summary.violations.slice(0, 20) }, null, 2),
);
console.log(`\nWrote evals/results/${relative}`);
if (providerTrouble.dailyQuotaUsedUp) {
  console.error("Stopped early: the model's daily quota is used up. Results so far are saved.");
}
if (summary.constraintViolations > 0) process.exitCode = 1;

async function evaluate(
  intent: Intent,
  run: number,
  target: Target,
  model: LanguageModel,
  catalog: Catalog,
): Promise<Result> {
  let transcript: Transcript;
  for (let attempt = 1; ; attempt++) {
    const refusedBefore = providerTrouble.refusedCalls;
    transcript = await runConversation(intent, target, model);
    // The provider refused a call (rate limit): Genie never had a fair chance, so don't grade it.
    if (providerTrouble.refusedCalls > refusedBefore && !transcript.error) {
      transcript.error = "the model provider refused calls (rate limit or quota)";
    }
    // A failed turn is usually provider trouble (overloaded, rate limit), not Genie's fault: try
    // the conversation again with a fresh user, at most twice. If it keeps failing it is
    // reported as an error, never graded.
    const providerFault = transcript.error && PROVIDER_FAULT.test(transcript.error);
    if (!providerFault || attempt > 2 || providerTrouble.dailyQuotaUsedUp) break;
    console.warn(`#${intent.id} run ${run}: ${transcript.error}; trying again in 30s.`);
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
  const base = {
    intentId: intent.id,
    run,
    text: intent.text,
    skipped: transcript.skipped,
    error: transcript.error,
    turns: transcript.turns.map((t) => ({
      user: t.user,
      reply: messageText(t.reply),
      tools: t.reply.parts.flatMap((p) => (p.type === "dynamic-tool" ? [p.toolName] : [])),
      ms: t.ms,
    })),
    tokens: transcript.turns.reduce(
      (sum, t) => ({
        inputTokens: sum.inputTokens + (t.reply.metadata?.usage?.inputTokens ?? 0),
        outputTokens: sum.outputTokens + (t.reply.metadata?.usage?.outputTokens ?? 0),
      }),
      { inputTokens: 0, outputTokens: 0 },
    ),
  };
  if (transcript.skipped || transcript.error || !transcript.userId) return base;
  const facts = await loadFacts(target.db, transcript.userId);
  return { ...base, grade: grade(intent, transcript.turns, facts, catalog) };
}

function progressLine(r: Result) {
  const head = `#${String(r.intentId).padStart(2)} run ${r.run}`;
  if (r.skipped) return `${head}  SKIP  ${r.skipped}`;
  if (r.error) return `${head}  ERROR ${r.error}`;
  const g = r.grade!;
  const failed = [
    ...g.checks.filter((c) => !c.pass).map((c) => c.name),
    ...g.violations.map((v) => `VIOLATION ${v.code}`),
  ];
  const ms = r.turns.reduce((n, t) => n + t.ms, 0);
  return `${head}  ${g.success ? "PASS" : "FAIL"}  ${r.turns.length} turns, ${g.toolCalls} tools, ${(ms / 1000).toFixed(1)}s  ${g.outcome}${failed.length ? "  ✗ " + failed.join(", ") : ""}`;
}
