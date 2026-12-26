/** Combining eval runs: latest graded results per intent, one model only. */
import { describe, expect, it } from "vitest";
import { combine, idRanges, type ResultFile } from "./combine";
import type { Result } from "./report";

const result = (intentId: number, run: number, graded = true): Result => ({
  intentId,
  run,
  text: `intent ${intentId}`,
  turns: [],
  tokens: { inputTokens: 0, outputTokens: 0 },
  ...(graded
    ? { grade: { success: true, outcome: "ordered", checks: [], violations: [], toolCalls: 1 } }
    : { error: "quota" }),
});

const file = (
  name: string,
  startedAt: string,
  results: Result[],
  modelId = "flash-lite",
): ResultFile => ({
  name,
  startedAt,
  summary: { target: "local", provider: "google", modelId, runs: 3 },
  results,
});

describe("combine", () => {
  it("takes each intent from the latest file that graded it", () => {
    const { results, sources, model } = combine([
      file("b.json", "2026-12-22T17:00:00Z", [result(1, 1), result(2, 1)]),
      file("a.json", "2026-12-22T15:00:00Z", [result(1, 1), result(1, 2), result(3, 1)]),
      // Intent 2 only errored here (quota): the graded run in b.json stays.
      file("c.json", "2026-12-22T18:00:00Z", [result(2, 1, false), result(4, 1)]),
    ]);
    expect(results.map((r) => [r.intentId, r.run, !!r.grade])).toEqual([
      [1, 1, true],
      [2, 1, true],
      [3, 1, true],
      [4, 1, true],
    ]);
    expect(sources).toEqual([
      { name: "b.json", intentIds: [1, 2] },
      { name: "a.json", intentIds: [3] },
      { name: "c.json", intentIds: [4] },
    ]);
    expect(model).toEqual({ provider: "google", modelId: "flash-lite", target: "local" });
  });

  it("never mixes models: only files for the newest file's model count", () => {
    const { results } = combine([
      file("old.json", "2026-12-21T10:00:00Z", [result(9, 1)], "flash"),
      file("new.json", "2026-12-22T10:00:00Z", [result(1, 1)]),
    ]);
    expect(results.map((r) => r.intentId)).toEqual([1]);
  });

  it("keeps an intent that only ever errored, so it shows up as an error", () => {
    const { results } = combine([file("a.json", "2026-12-22T10:00:00Z", [result(5, 1, false)])]);
    expect(results).toHaveLength(1);
    expect(combine([]).model).toBeNull();
  });
});

describe("idRanges", () => {
  it("shortens runs of ids", () => {
    expect(idRanges([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7-8");
    expect(idRanges([])).toBe("");
  });
});
