/**
 * Combines many eval runs into one set of results (used by pnpm eval:report, report-cli.ts).
 *
 * The free tier allows only a few dozen conversations a day, so the intents run in pieces and
 * each piece writes its own evals/results/<timestamp>.json. Given all those files, for every
 * intent this takes the results of the latest file that graded it (a file where the intent only
 * errored, e.g. on a used-up quota, does not replace an earlier graded one). Only files for the
 * same model as the newest file count, so numbers from different models never mix.
 */
import type { Result, Summary } from "./report";

export type ResultFile = {
  name: string;
  startedAt: string;
  summary: Pick<Summary, "target" | "provider" | "modelId" | "runs">;
  results: Result[];
};

export type Combined = {
  results: Result[];
  sources: { name: string; intentIds: number[] }[];
  /** The model all these results are for, and the targets they ran on. */
  model: { provider: string; modelId: string; target: string } | null;
};

/** The latest graded results per intent, from files for the newest file's model. */
export function combine(files: ResultFile[]): Combined {
  const sorted = [...files].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const newest = sorted.at(-1);
  if (!newest) return { results: [], sources: [], model: null };
  const sameModel = sorted.filter(
    (f) =>
      f.summary.provider === newest.summary.provider &&
      f.summary.modelId === newest.summary.modelId,
  );

  const byIntent = new Map<number, { file: string; results: Result[] }>();
  for (const file of sameModel) {
    const ids = new Set(file.results.map((r) => r.intentId));
    for (const id of ids) {
      const mine = file.results.filter((r) => r.intentId === id);
      const graded = mine.some((r) => r.grade);
      if (graded || !byIntent.has(id)) byIntent.set(id, { file: file.name, results: mine });
    }
  }

  const ids = [...byIntent.keys()].sort((a, b) => a - b);
  const sources = new Map<string, number[]>();
  for (const id of ids) {
    const file = byIntent.get(id)!.file;
    sources.set(file, [...(sources.get(file) ?? []), id]);
  }
  return {
    results: ids.flatMap((id) => byIntent.get(id)!.results),
    sources: [...sources].map(([name, intentIds]) => ({ name, intentIds })),
    model: {
      provider: newest.summary.provider,
      modelId: newest.summary.modelId,
      target: [...new Set(sameModel.map((f) => f.summary.target))].join("+"),
    },
  };
}

/** [1,2,3,5,7,8] → "1-3, 5, 7-8" */
export function idRanges(ids: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < ids.length;) {
    let j = i;
    while (j + 1 < ids.length && ids[j + 1] === ids[j]! + 1) j++;
    parts.push(i === j ? `${ids[i]}` : `${ids[i]}-${ids[j]}`);
    i = j + 1;
  }
  return parts.join(", ");
}
