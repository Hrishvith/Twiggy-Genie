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

No real-model runs yet. Run `pnpm eval --runs 3` with an LLM key in `apps/web/.env.local`.
