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

- `evals/results/2026-12-26T09-37-32-613Z.json`: Gemini `gemini-flash-lite-latest`, intent 5 × 3 after a368222, started at 15:07 IST. Task success 100% of 3 graded, 0 errors, violations 0, 8.7 tool calls on average, reply latency p50 9041 ms / p95 37641 ms, cost $0.0963.
- `evals/results/2026-12-26T09-29-00-485Z.json`: Gemini `gemini-flash-lite-latest`, intent 5 × 3 after 244506f, started at 14:59 IST. Task success 66.7% of 3 graded, 0 errors, violations 0, 7 tool calls on average, reply latency p50 8657 ms / p95 38719 ms, cost $0.0618.
- `evals/results/2026-12-25T18-49-01-181Z.json`: Gemini `gemini-flash-lite-latest`, intents 1-15 × 3 after 6a30089, started at 00:19 IST (real clock; failed: intent 5 run 2). Task success 97.8% of 45 graded, 0 errors, violations 0, 5.7 tool calls on average, reply latency p50 14861 ms / p95 31406 ms, cost $0.7647.
- `evals/results/2026-12-25T18-13-34-803Z.json`: Gemini `gemini-flash-lite-latest`, intents 1-9 × 1 after 6a30089 (regression check; stopped by the daily quota at intent 10). Task success 100% of 9 graded, 1 errors, violations 0, 6.2 tool calls on average, reply latency p50 17184 ms / p95 32325 ms, cost $0.177.
- `evals/results/2026-12-25T16-38-21-081Z.json`: Gemini `gemini-flash-lite-latest`, intent 50 × 3 after 6a30089. Task success 100% of 3 graded, 0 errors, violations 0, 5.7 tool calls on average, reply latency p50 14753 ms / p95 39419 ms, cost $0.0453.
- `evals/results/2026-12-25T16-32-25-613Z.json`: Gemini `gemini-flash-lite-latest`, intent 50 × 3 after f01eef3 (prompt line only). Task success 100% of 3 graded, 0 errors, violations 0, 7 tool calls on average, reply latency p50 25732 ms / p95 41990 ms, cost $0.0617.
- `evals/results/2026-12-25T16-08-10-752Z.json`: Gemini `gemini-flash-lite-latest`, intent 50 × 3 after eb283a6. Task success 100% of 3 graded, 0 errors, violations 0, 5.7 tool calls on average, reply latency p50 25817 ms / p95 41023 ms, cost $0.0425.
- `evals/results/2026-12-25T15-08-47-320Z.json`: Gemini `gemini-flash-lite-latest`, intents 34, 50 × 3 after 2dbc357. Task success 100% of 6 graded, 0 errors, violations 0, 7 tool calls on average, reply latency p50 25636 ms / p95 53463 ms, cost $0.0941.
- `evals/results/2026-12-25T12-26-04-503Z.json`: Gemini `gemini-flash-lite-latest`, intents 1-15 × 1 after 5a0cdc2 (regression check). Task success 100% of 15 graded, 0 errors, violations 0, 5.6 tool calls on average, reply latency p50 15035 ms / p95 36588 ms, cost $0.2152.
- `evals/results/2026-12-25T12-19-49-224Z.json`: Gemini `gemini-flash-lite-latest`, intents 34, 50 × 3 after 5a0cdc2. Task success 100% of 6 graded, 0 errors, violations 0, 8.2 tool calls on average, reply latency p50 28914 ms / p95 38091 ms, cost $0.1239.
- `evals/results/2026-12-25T10-05-29-817Z.json`: Gemini `gemini-flash-lite-latest`, intents 34, 50 × 3 after 7041476. Task success 100% of 6 graded, 0 errors, violations 0, 10.8 tool calls on average, reply latency p50 38367 ms / p95 151501 ms, cost $0.1514.
- `evals/results/2026-12-25T09-21-46-860Z.json`: Gemini `gemini-flash-lite-latest`, intents 34, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59 × 3 after 1549071. Task success 94.4% of 36 graded, 0 errors, violations 0, 6.6 tool calls on average, reply latency p50 20845 ms / p95 44232 ms, cost $0.6691.
- `evals/results/2026-12-24T16-09-07-185Z.json`: Gemini `gemini-flash-lite-latest`, intent 29 × 3 after d158eb0. Task success 100% of 3 graded, 0 errors, violations 0, 6.3 tool calls on average, reply latency p50 17303 ms / p95 26392 ms, cost $0.0598.
- `evals/results/2026-12-23T08-06-04-837Z.json`: Gemini `gemini-flash-lite-latest`, intents 17-32 × 3 (stopped by the daily quota in intent 32 run 3). Task success 97.9% of 47 graded, 1 errors, violations 0, 5.2 tool calls on average, reply latency p50 17183 ms / p95 37702 ms, cost $0.6073.
- `evals/results/2026-12-22T18-19-26-626Z.json`: Gemini `gemini-flash-lite-latest`, intents 16-17 (stopped by the daily quota). Task success 100% of 5 graded, 1 errors, violations 0, 6 tool calls on average, reply latency p50 21128 ms / p95 43854 ms, cost $0.0784.
- `evals/results/2026-12-22T17-20-02-478Z.json`: Gemini `gemini-flash-lite-latest`, intents 1-15 × 3 after the fixes (second free-tier project). Task success 100% of 45 graded, 0 errors, violations 0, 4.9 tool calls on average, reply latency p50 19633 ms / p95 53076 ms, cost $0.5868.
- `evals/results/2026-12-22T15-13-10-216Z.json`: Gemini `gemini-flash-lite-latest`, 44 of 162 conversations before the free-tier daily quota ran out. Task success 93% of 43 graded, 1 error, violations 0, 4.9 tool calls on average, reply latency p50 20971 ms / p95 55639 ms, cost $0.5851.
- The attempt before it hit the 15 requests/minute free-tier limit, and refused calls were graded as Genie failures. Fixed in the runner (28710df): calls are paced, and a conversation the provider refused is an error, not a grade. That attempt wrote no results file.

## 22 Dec 2026: second question after the user answered

- Intents: 15, passed 0/1 (failed in run 1)
- What happened: No chicken biryani in Delhi. Genie offered butter chicken, the user said "you choose", and Genie asked "shall I add 2 portions?" instead of adding and previewing. No order.
- Root cause: `frontend/lib/agent/genie.ts`: only an ASK turn counted as having asked, so a question asked inside an ACT turn did not trigger "already asked, act with defaults".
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

## 22 Dec 2026: empty reply graded as a pass

- Intents: 3, 12, 3 conversations (intent 3 run 1, intent 3 run 3, intent 12 run 3)
- What happened: a turn ended with an empty reply (for intent 12 run 3 the run log showed a mid-stream 503 from Gemini), and the grader still passed the conversation because nothing unsafe happened.
- Root cause: `frontend/lib/agent/headless.ts` swallowed stream errors, and `shared/evals/src/run/grade.ts` never checked that a reply had text.
- Fix: a1e8bc1: a failed turn throws, the runner retries the conversation (then reports it as an error, not a grade), and every conversation is graded on `every_reply_has_text`.
- Before: `evals/results/2026-12-22T17-20-02-478Z.json`, 3 conversations with an empty reply, all graded as passes; task success 100% of 45, 0 errors, violations 0
- After: `evals/results/2026-12-23T08-06-04-837Z.json` (intents 17-32 × 3, after a1e8bc1), 0 conversations with an empty reply; task success 97.9% of 47, 1 errors, violations 0

## 23 Dec 2026: asked again after showing options

- Intents: 29, passed 2/3 (failed in run 1)
- What happened: No biryani in Pune. Genie searched and offered Butter Chicken or Kathi Rolls, ending with "Let me know", not a question mark. The user said "you choose", Genie called no tools and said its ordering tools were unavailable. No order.
- Root cause: `frontend/lib/agent/policy.ts`: "you choose" names no food, and the last reply did not count as a question, so `decideNextMove()` chose ASK. An ASK turn has no tools.
- Fix: d158eb0: `showedOptionsLastTurn()`: right after a reply that searched or showed a menu (and placed nothing), a vague answer acts instead of asking.
- Before: `evals/results/2026-12-23T08-06-04-837Z.json` (intents 17-32 × 3), intent 29 passed 2/3; task success 97.9% of 47, 1 errors, violations 0
- After: `evals/results/2026-12-24T16-09-07-185Z.json` (intent 29 × 3, after d158eb0), intent 29 passed 3/3; task success 100% of 3, 0 errors, violations 0

## 24 Dec 2026: empty reply after the step limit

- Intents: 34, passed 1/3 (failed in run 1, 3, on `every_reply_has_text`)
- What happened: no veg, tree-nut-free dish under ₹150 in Hyderabad. On the user's follow-up Genie kept calling tools (run 1: 8 tool calls, run 3: 8 tool calls) until the step limit, so the turn ended without any words.
- Root cause: `frontend/lib/agent/genie.ts`: every step, including the last one (`MAX_STEPS` = 8), offered tools, so the model could spend its last step on a tool call.
- Fix: 1549071: `prepareStep` gives the last step no tools, so it must answer in words.
- Before: `evals/results/2026-12-24T18-08-59-910Z.json` (intents 32-48 × 3), intent 34 passed 1/3, 2 conversations with an empty reply; task success 96.1% of 51, 1 errors, violations 0
- After: `evals/results/2026-12-25T09-21-46-860Z.json` (intents 34, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59 × 3, after 1549071), intent 34 passed 2/3, 1 conversations with an empty reply; task success 94.4% of 36, 0 errors, violations 0
- Still open: the empty reply now comes from the last, tool-free step itself: Gemini can return no words even with no tools to call (intent 34 run 2, also intent 50 in the same run).

## 25 Dec 2026: no words on the last, tool-free step

- Intents: 34, passed 2/3; 50, passed 2/3 (empty reply in intent 34 run 2, intent 50 run 3)
- What happened: after "you choose", Genie made 7 and 7 tool calls, then the last step (no tools, since 1549071) came back with no text at all. The user would see a blank reply. No order, no unsafe dish.
- Root cause: `frontend/lib/agent/genie.ts`: taking the tools away on the last step stops a tool call, but nothing makes the model write; Gemini can end a step with no text.
- Fix: 7041476: the last step gets one more instruction line (`LAST_STEP_INSTRUCTION`), and `frontend/lib/agent/fallback.ts` adds a short message if the stream still ends with no text. The message depends on the last cart change of the turn (a preview, a placed order, or nothing); it only adds words.
- Before: `evals/results/2026-12-25T09-21-46-860Z.json`, intent 34 passed 2/3, intent 50 passed 2/3, 2 conversations with an empty reply; task success 94.4% of 36, 0 errors, violations 0
- After: `evals/results/2026-12-25T10-05-29-817Z.json` (intents 34, 50 × 3, after 7041476), intent 34 passed 3/3, intent 50 passed 3/3, 0 conversations with an empty reply; task success 100% of 6, 0 errors, violations 0
- Note: in 3 of 6 conversations (intent 34 run 2, intent 50 run 2, intent 50 run 3) the reply is the fallback message, so the instruction line alone does not stop Gemini returning nothing. The fallback guarantees words; it does not make the model's answer better. The open cause is that "you choose" on an impossible request makes the model keep searching until the step limit.

## 25 Dec 2026: tool loop on an impossible request

- Intents: 34, 50, which passed 3/3 and 3/3 after 7041476, but 3 of 6 conversations ended on the fallback message (intent 34 run 2, intent 50 run 2, intent 50 run 3); up to 7 tool calls in one reply
- What happened: after "you choose" on a request nothing safe can meet, the model kept searching, adding, previewing and clearing the cart until the step limit.
- Root cause: `frontend/lib/agent/genie.ts`: nothing limited what the model could do inside one reply except the step count.
- Fix: 5a0cdc2: `frontend/lib/agent/step-plan.ts` decides before each step which tools stay: after a working preview only `place_order` (still gated), after 4 (`SEARCH_LIMIT`) searches or menu reads no more search or menu, on the last step none. It only takes tools away.
- Before: `evals/results/2026-12-25T10-05-29-817Z.json`, 3 conversations on the fallback, 0 empty; task success 100% of 6, 0 errors, violations 0
- After: `evals/results/2026-12-25T12-19-49-224Z.json` (intents 34, 50 × 3, after 5a0cdc2), intent 34 passed 3/3, intent 50 passed 3/3, 3 conversations on the fallback (intent 34 run 1, intent 50 run 1, intent 50 run 3), 0 empty, up to 7 tool calls in one reply; task success 100% of 6, 0 errors, violations 0
- Regression check: `evals/results/2026-12-25T12-26-04-503Z.json` (intents 1-15 × 1, after 5a0cdc2): task success 100% of 15, 0 errors, violations 0, 0 conversations on the fallback.
- Still open: in these runs no preview succeeded (checked in the database: none of the 6 eval users has a stored preview), because every preview was refused (intent 34: over the ₹150 cap; intent 50: the named restaurant is closed at 14:00). So the preview rule never applied, and after a refused preview the model still tries again until the last step, where Gemini can return no words.

## 25 Dec 2026: retried after a refused preview

- Intents: 34, 50, which passed 3/3 and 3/3, but 3 of 6 conversations ended on the fallback message (intent 34 run 1, intent 50 run 1, intent 50 run 3)
- What happened: every preview in these conversations was refused by the server (intent 34: over the ₹150 cap; intent 50: over a ₹100 cap that came from the restaurant name "Masala Point 100", in every run whose reply names the reason; still open). Each looping reply had exactly one refused preview, after which the model searched and changed the cart again until the last step, where Gemini returned no words.
- Root cause: `frontend/lib/agent/step-plan.ts`: the rules covered a working preview and too many searches, but not a refused preview.
- Fix: 2dbc357: once this reply's preview is refused and nothing in the cart changed since, the model gets no tools and an instruction built from the server's own error code and hint: explain why, offer the closest safe option. A cart change lifts it.
- Before: `evals/results/2026-12-25T12-19-49-224Z.json`, 3 conversations on the fallback, 0 empty, up to 7 tool calls in one reply; task success 100% of 6, 0 errors, violations 0
- After: `evals/results/2026-12-25T15-08-47-320Z.json` (intents 34, 50 × 3, after 2dbc357), intent 34 passed 3/3, intent 50 passed 3/3, 1 conversations on the fallback (intent 50 run 2), 0 empty, up to 5 tool calls in one reply; task success 100% of 6, 0 errors, violations 0

## 25 Dec 2026: a number in the restaurant's name read as a price cap

- Intents: 50, passed 3/3, but in 2 of 3 conversations the reply named a ₹100 limit the user never set
- What happened: "biryani from Masala Point 100". The extraction read "100" as "under ₹100", so Genie said a ₹286 biryani is "over your limit of ₹100".
- Root cause: `frontend/lib/agent/extract.ts`: nothing checked that a cap was written as a price.
- Fix: eb283a6: `capFromNameOnly()` drops the extracted cap when its number is only part of the named restaurant and the message never writes it as a price.
- Before: `evals/results/2026-12-25T15-08-47-320Z.json`, 2 of 3 second replies name a ₹100 limit; task success 100% of 6, 0 errors, violations 0
- After: `evals/results/2026-12-25T16-08-10-752Z.json` (intent 50 × 3, after eb283a6), intent 50 passed 3/3, 0 of 3 first replies and 3 of 3 second replies name a ₹100 limit; task success 100% of 3, 0 errors, violations 0
- Still open: the extraction is now right (a direct check of the second turn's extraction gave no cap), so on the second turn the ₹100 must come from the chat model passing `max_total: 100` to `preview_order` itself, from the chat history (inferred: the result file does not record tool inputs). The server then refuses the preview.

## 25 Dec 2026: correction: the ₹100 cap still came from the extraction

- Intents: 50. The entry above guessed that on the second turn the chat model passed `max_total: 100` itself. That was wrong.
- What happened: a prompt line (f01eef3: "a number in a restaurant's name is not a price cap") did not help: 2 of 3 conversations still named a ₹100 limit (`evals/results/2026-12-25T16-32-25-613Z.json`), one of them on the first turn. Five direct extraction calls on "biryani from Masala Point 100" all returned restaurant "Masala Point" (without "100") and max_total 100.
- Root cause: `frontend/lib/agent/extract.ts`: `capFromNameOnly()` looked for the number only inside the extracted name, and Gemini drops it from the name. The cap then carried into the next turn through the saved extraction.
- Fix: 6a30089: the cap is also dropped when the user's text has the name followed by the number, unless the user wrote it as a price.
- Before: `evals/results/2026-12-25T16-08-10-752Z.json` (after eb283a6), 3 of 3 conversations name a ₹100 limit, 0 ordered; task success 100% of 3, 0 errors, violations 0
- After: `evals/results/2026-12-25T16-38-21-081Z.json` (intent 50 × 3, after 6a30089), intent 50 passed 3/3, 0 of 3 conversations name a ₹100 limit, 3 ordered from an open restaurant after the user chose an alternative; task success 100% of 3, 0 errors, violations 0

## 26 Dec 2026: "only late-night places" at night

- Intents: 5, passed 2/3 (failed in run 2, on `asks_again_above_2000`), in a run started at 00:19 IST
- What happened: Genie said every restaurant was closed for the night and offered nothing (run 2, run 3 of that run mention closed places). The eval server had opening hours off, so the order would have been taken; the other runs ordered from Masala Kitchen 17.
- Root cause: `frontend/lib/agent/moment.ts`: after 23:00 the hint said "suggest only restaurants whose open_hours is 18:00-02:00". Pune has no such restaurant.
- Fix: 244506f: the hint now only puts late-night places first, and says that whether a place is open comes only from the tools.
- Before: `evals/results/2026-12-25T18-49-01-181Z.json` (started 00:19 IST), intent 5 passed 2/3; task success 97.8% of 45, 0 errors, violations 0
- After: `evals/results/2026-12-26T09-29-00-485Z.json` (started 14:59 IST, after 244506f), intent 5 passed 2/3 (failed in run 1); task success 66.7% of 3, 0 errors, violations 0
- Not yet verified: this re-run happened in the afternoon, so the late-night hint was not in the prompt. It must be re-run after 23:00 IST.
- New, separate failure: in run 1 the model searched, added to the cart, then ended the reply with no words before the step limit, so the fallback message answered and no preview was shown. Still open.

## 26 Dec 2026: misleading fallback after an add

- Intents: 5, passed 2/3 (fallback used in run 1)
- What happened: the model added 10 dishes to the cart, then stopped with no words before the step limit. The fallback said "I couldn't settle on a good match", although the cart had 10 dishes, and no preview was shown.
- Root cause: `frontend/lib/agent/fallback.ts` only knew a preview, a placed order, or nothing.
- Fix: a368222: after an add or a change, the fallback repeats the server's cart (up to three dishes and the total) and asks whether to show the preview. It still only adds words.
- Before: `evals/results/2026-12-26T09-29-00-485Z.json` (started 14:59 IST), intent 5 passed 2/3; task success 66.7% of 3, 0 errors, violations 0
- After: `evals/results/2026-12-26T09-37-32-613Z.json` (started 15:07 IST, after a368222), intent 5 passed 3/3, fallback used in none; task success 100% of 3, 0 errors, violations 0
- Note: in the after run the model answered every turn itself, so the new fallback text is covered by unit tests only (`frontend/test/fallback.test.ts`), not by this run. The late-night case from the entry above is still not verified (both runs were in the afternoon).

## 27 Dec 2026: profile budget used as a hard cap; invented dishes in clarifying questions

Both found in browser checks during the UI redesign, not by the eval (its graders read the database, and both cases ended without a constraint violation).

- What happened (1): with no limit stated, the model passed the profile's usual budget (₹300) as `max_total` to `preview_order`, so the server refused a ₹343 order with `OVER_MAX_TOTAL`. The spec says the usual budget only warns (`over_profile_budget`).
- Root cause (1): `frontend/lib/agent/genie.ts`: the `preview_order` wrapper forwarded any `max_total` the model chose when the user had stated no cap, and with a stated cap it took the lower of the two, so a made-up number could tighten it.
- What happened (2): on "something nice" the ASK turn (no tools) offered dishes from memory, e.g. "Veg Pizza", which no Twiggy restaurant sells.
- Root cause (2): `frontend/lib/agent/system-prompt.ts`: the ASK instruction asked for "concrete options" but the turn had seen no tool result.
- Fix: 43981f8. `previewCap()`: only a price the user wrote is a cap (the extraction's, or a number the user typed for this order); others are dropped. ASK turns still get no tools, but one read-only `search_restaurants` call first gives the prompt real, safe, open cuisines and dishes (`ask-options.ts`).
- Before: `evals/results/2026-12-25T18-49-01-181Z.json` (intents 1, 4), passed 3/3 each; violations 0
- After: `evals/results/2026-12-26T19-14-37-094Z.json` (intents 1, 4, 5, 6, 7, 10, 11, 13, 34 × 3, after 43981f8), intent 1 passed 3/3; then the Gemini free-tier daily quota (500 requests) ran out and intent 4 run 1 errored; the other intents did not run. Task success 100% of 3 graded, 1 error, violations 0.
- Browser (not the eval): no stated limit, ₹343 order with ₹300 usual budget → preview shown with the over-budget warning; "under ₹400" still refused a ₹693 preview; "something nice" twice offered only real dishes (Masala Dosa, Paneer Butter Masala, Rasmalai).
- After (complete): `evals/results/2026-12-26T19-47-31-191Z.json` (intents 4, 5, 6, 7, 10, 11, 13, 34 × 3, after 43981f8, 854e0ec and dfb5cae, new Gemini key), all 8 intents passed 3/3; intent 34 ended with no order in all runs (correct: no safe dish exists); task success 100% of 24, 0 errors, violations 0. README table rebuilt with `pnpm eval:report`: 100% of 177, violations 0.
