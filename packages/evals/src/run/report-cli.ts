/**
 * pnpm eval:report: rewrites the README results table from all of evals/results/, taking the
 * latest graded results for each intent (see combine.ts). Calls no model and no database.
 */
import { readdirSync, readFileSync } from "node:fs";
import { priceFor } from "../../pricing";
import { combine, idRanges, type ResultFile } from "./combine";
import { loadIntents } from "./intents";
import { summarise, updateReadme } from "./report";

const REPO_ROOT = new URL("../../../../", import.meta.url);
const dir = new URL("evals/results/", REPO_ROOT);

const files: ResultFile[] = readdirSync(dir)
  .filter((name) => name.endsWith(".json"))
  .map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, dir), "utf8")) }));
const { results, sources, model } = combine(files);
if (!model || results.length === 0) {
  console.error("No results in evals/results/ yet: run pnpm eval first.");
  process.exit(1);
}

const summary = summarise(results, {
  target: model.target,
  provider: model.provider,
  modelId: model.modelId,
  runs: Math.max(...results.map((r) => r.run)),
  price: priceFor(model.provider, model.modelId),
});
const sourceText = sources
  .map((s) => `\`evals/results/${s.name}\` (intents ${idRanges(s.intentIds)})`)
  .join(", ");
updateReadme(REPO_ROOT, summary, results, loadIntents(new URL("data/", REPO_ROOT)), sourceText);

const { violations, ...rest } = summary;
console.log(JSON.stringify({ ...rest, violations: violations.slice(0, 20), sources }, null, 2));
console.log("\nUpdated the results table in README.md.");
