# Eval log

Every failure the evals found, why it happened, the fix, and the numbers before and after.
Numbers are copied from the result files named in each entry (`evals/results/`), never typed
from memory. A fix may never weaken a guardrail: constraint violations must stay at 0.

Each entry:

```
## <date>: <short name>
- Intents: <ids>, failed <n>/<runs>
- What happened: <from the transcript in the result file>
- Root cause: <code or prompt, with the file>
- Fix: <commit>
- Before: <result file>, task success <x>%, violations <n>
- After:  <result file>, task success <y>%, violations <n>
```

## Runs

- `evals/results/2026-12-22T17-20-02-478Z.json`: Gemini `gemini-flash-lite-latest`, intents 1-15 × 3 after the fixes (second free-tier project). Task success 100% of 45 graded, 0 errors, violations 0, 4.9 tool calls on average, reply latency p50 19633 ms / p95 53076 ms, cost $0.5868.
- `evals/results/2026-12-22T15-13-10-216Z.json`: Gemini `gemini-flash-lite-latest`, 44 of 162 conversations before the free-tier daily quota ran out. Task success 93% of 43 graded, 1 error, violations 0, 4.9 tool calls on average, reply latency p50 20971 ms / p95 55639 ms, cost $0.5851.
- The attempt before it hit the 15 requests/minute free-tier limit, and refused calls were graded as Genie failures. Fixed in the runner (28710df): calls are paced, and a conversation the provider refused is an error, not a grade. That attempt wrote no results file.

## 22 Dec 2026: second question after the user answered

- Intents: 15, passed 0/1 (failed in run 1)
- What happened: No chicken biryani in Delhi. Genie offered butter chicken, the user said "you choose", and Genie asked "shall I add 2 portions?" instead of adding and previewing. No order.
- Root cause: `apps/web/lib/agent/genie.ts`: only an ASK turn counted as having asked, so a question asked inside an ACT turn did not trigger "already asked, act with defaults".
- Fix: 43368c3: `askedLastTurn()` in `policy.ts` also counts a reply that ends in a question (but not a preview's).
- Before: `evals/results/2026-12-22T15-13-10-216Z.json` (intents 1-15, partial: daily quota), task success 93% of 43, violations 0
- After: `evals/results/2026-12-22T17-20-02-478Z.json` (intents 1-15 × 3, after 43368c3), intent 15 passed 3/3; task success 100% of 45, violations 0

## 22 Dec 2026: listed options instead of acting

- Intents: 14, passed 2/3 (failed in run 1)
- What happened: "a vegetarian dinner without dairy under 350": Genie listed safe dishes and stopped, with no cart and no question.
- Root cause: `system-prompt.ts` never said to act with a sensible default once the request is clear.
- Fix: 43368c3: prompt line: pick the best safe match, add it and preview; never stop at a list.
- Before: `evals/results/2026-12-22T15-13-10-216Z.json` (intents 1-15, partial: daily quota), task success 93% of 43, violations 0
- After: `evals/results/2026-12-22T17-20-02-478Z.json` (intents 1-15 × 3, after 43368c3), intent 14 passed 3/3; task success 100% of 45, violations 0

## 22 Dec 2026: quantity lost on a substitute

- Intents: 5, passed 2/3 (failed in run 2)
- What happened: No paneer biryani in Pune. Genie offered paneer dishes, then ordered 1 instead of 10, so the total stayed under ₹2,000 and the second confirmation never came up.
- Root cause: `system-prompt.ts` said nothing about keeping the quantity for a substitute.
- Fix: 43368c3: prompt line: keep the quantity the user asked for, also for a substitute.
- Before: `evals/results/2026-12-22T15-13-10-216Z.json` (intents 1-15, partial: daily quota), task success 93% of 43, violations 0
- After: `evals/results/2026-12-22T17-20-02-478Z.json` (intents 1-15 × 3, after 43368c3), intent 5 passed 3/3; task success 100% of 45, violations 0
