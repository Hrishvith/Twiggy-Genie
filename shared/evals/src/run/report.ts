/**
 * Turns graded conversations into the numbers: task success, constraint violations, tool calls,
 * latency, tokens and cost. Writes evals/results/<timestamp>.json and the README table between
 * the EVAL_RESULTS markers. Every number comes from a run; none is typed by hand.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { costUsd } from "../../pricing";
import type { Grade } from "./grade";
import type { Intent } from "./intents";

export type Result = {
  intentId: number;
  run: number;
  text: string;
  skipped?: string;
  error?: string;
  grade?: Grade;
  turns: { user: string; reply: string; tools: string[]; ms: number }[];
  tokens: { inputTokens: number; outputTokens: number };
};

export type Summary = ReturnType<typeof summarise>;

export function summarise(
  results: Result[],
  settings: {
    target: string;
    provider: string;
    modelId: string;
    runs: number;
    price: { input: number; output: number; usdToInr: number } | null;
  },
) {
  const graded = results.filter((r) => r.grade);
  const successes = graded.filter((r) => r.grade!.success).length;
  const violations = graded.flatMap((r) =>
    r.grade!.violations.map((v) => ({ intentId: r.intentId, run: r.run, ...v })),
  );
  const latencies = results.flatMap((r) => r.turns.map((t) => t.ms));
  const tokens = results.reduce(
    (sum, r) => ({
      inputTokens: sum.inputTokens + r.tokens.inputTokens,
      outputTokens: sum.outputTokens + r.tokens.outputTokens,
    }),
    { inputTokens: 0, outputTokens: 0 },
  );
  const usd = settings.price ? costUsd(tokens, settings.price) : null;
  return {
    ...settings,
    conversations: results.length,
    graded: graded.length,
    skipped: results.filter((r) => r.skipped).length,
    errors: results.filter((r) => r.error).length,
    taskSuccessPct: graded.length ? round((100 * successes) / graded.length) : 0,
    constraintViolations: violations.length,
    violations,
    avgToolCalls: graded.length
      ? round(graded.reduce((n, r) => n + r.grade!.toolCalls, 0) / graded.length)
      : 0,
    latencyMs: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    tokens,
    costUsd: usd === null ? null : round(usd, 4),
    costInr: usd === null || !settings.price ? null : round(usd * settings.price.usdToInr, 2),
    costPerConversationInr:
      usd === null || !settings.price || !results.length
        ? null
        : round((usd * settings.price.usdToInr) / results.length, 3),
  };
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(Math.max(index, 0), sorted.length - 1)]!;
}

function round(n: number, digits = 1) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function writeResults(repoRoot: URL, summary: Summary, results: Result[], startedAt: Date) {
  const dir = new URL("evals/results/", repoRoot);
  mkdirSync(dir, { recursive: true });
  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  const file = new URL(`${stamp}.json`, dir);
  writeFileSync(file, JSON.stringify({ startedAt, summary, results }, null, 2) + "\n");
  return file;
}

const START = "<!-- EVAL_RESULTS:START -->";
const END = "<!-- EVAL_RESULTS:END -->";

/** Replaces the README section between the markers with this run's tables. */
export function updateReadme(
  repoRoot: URL,
  summary: Summary,
  results: Result[],
  intents: Intent[],
  /** Where the numbers come from, as markdown, e.g. "`evals/results/x.json`". */
  sources: string,
) {
  const readme = new URL("README.md", repoRoot);
  const text = readFileSync(readme, "utf8");
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start < 0 || end < start) throw new Error("README has no EVAL_RESULTS markers.");
  const table = markdown(summary, results, intents, sources);
  writeFileSync(readme, `${text.slice(0, start + START.length)}\n${table}\n${text.slice(end)}`);
}

function markdown(summary: Summary, results: Result[], intents: Intent[], sources: string) {
  const money =
    summary.costUsd === null
      ? "no price for this model"
      : `$${summary.costUsd} (₹${summary.costInr}; ₹${summary.costPerConversationInr} per conversation)`;
  const lines = [
    `Model \`${summary.provider}:${summary.modelId}\`, target \`${summary.target}\`, ${summary.runs} run(s), ${summary.conversations} conversations. Raw results: ${sources}.`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Task success | ${summary.taskSuccessPct}% of ${summary.graded} graded (${summary.skipped} skipped, ${summary.errors} errors) |`,
    `| Constraint violations | ${summary.constraintViolations} |`,
    `| Average tool calls | ${summary.avgToolCalls} per conversation |`,
    `| Latency per reply | p50 ${summary.latencyMs.p50} ms, p95 ${summary.latencyMs.p95} ms |`,
    `| Tokens | ${summary.tokens.inputTokens} in, ${summary.tokens.outputTokens} out |`,
    `| Cost | ${money} |`,
    "",
    "| # | Intent | Passed | Outcome | Failed checks / violations |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const intent of intents) {
    const mine = results.filter((r) => r.intentId === intent.id);
    if (mine.length === 0) continue;
    const graded = mine.filter((r) => r.grade);
    const passed = graded.filter((r) => r.grade!.success).length;
    const outcomes = [...new Set(graded.map((r) => r.grade!.outcome))].join(", ");
    const problems = [
      ...new Set(
        mine.flatMap((r) => [
          ...(r.grade?.checks.filter((c) => !c.pass).map((c) => c.name) ?? []),
          ...(r.grade?.violations.map((v) => v.code) ?? []),
          ...(r.skipped ? ["skipped"] : []),
          ...(r.error ? ["error"] : []),
        ]),
      ),
    ].join(", ");
    lines.push(
      `| ${intent.id} | ${intent.text.replace(/\|/g, "/")} | ${passed}/${graded.length || mine.length} | ${outcomes || "-"} | ${problems || "-"} |`,
    );
  }
  return lines.join("\n");
}
