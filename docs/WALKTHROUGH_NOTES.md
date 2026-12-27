# Walkthrough notes

For each important file: **what it is for**, **the function to know**, and **one gotcha** worth
being able to explain. Order: server rules first, then the MCP layer, then Genie, then evals.
Big picture: [ARCHITECTURE.md](../ARCHITECTURE.md).

## shared/core (rules without I/O, unit-tested)

**`shared/core/src/policy.ts`**

- Purpose: the food-safety rule, "may this user have this dish?", used by menus, add, preview and place.
- Key: `checkDish()` returns allowed or the reasons (diet, allergen); `dietAllows()` is the diet table.
- Gotcha: eggetarian means veg **or** egg, and `jain_friendly` is only ever true on veg dishes, so "Chocolate Brownie" (egg) is refused for veg and jain users.

**`shared/core/src/allergens.ts`**

- Purpose: turns what people type ("peanuts", "paneer", "prawns", "nuts") into the 7 allergen labels.
- Key: `normaliseAllergens()`.
- Gotcha: a word it does not understand is reported back (400 from the API), never silently dropped, and plain "nuts" means **both** tree_nut and peanut.

**`shared/core/src/sanitize.ts`**

- Purpose: removes sentences in restaurant descriptions that give orders to an AI.
- Key: `sanitizeUntrustedText()` returns clean text plus `prompt_injection_suspected`.
- Gotcha: it is a convenience, not the defence; the real defence is that no tool can change the address, skip confirmation or change `is_open`.

**`shared/core/src/hours.ts`**

- Purpose: opening hours in Indian time, whatever timezone the server runs in.
- Key: `isOpenAt()`, `nextOpening()`, `availability()`.
- Gotcha: "18:00-02:00" crosses midnight: open at 01:00, closed at 14:00, and "opens at" can be tomorrow.

**`shared/core/src/eta.ts`**

- Purpose: delivery time = largest prep time + travel.
- Key: `etaMinutes()` (haversine `distanceKm()` ÷ 20 km/h + 5 min pickup, rounded up).
- Gotcha: the constants are exported and unit-tested; the cart uses the **largest** prep, not the sum.

**`shared/core/src/lifecycle.ts`**

- Purpose: order status from the clock.
- Key: `currentStatus()` from `placed_at`, now and `SIM_SPEED`.
- Gotcha: no timer decides status, so it survives restarts and serverless; `CANCELLABLE` allows cancel only in PLACED and ACCEPTED.

**`shared/core/src/pricing.ts`**

- Purpose: totals in whole rupees.
- Key: `priceCart()`, `isHighValue()` (strictly above ₹2,000).
- Gotcha: the delivery fee is inside `total`, so every cap and the ₹2,000 check include it.

## backend (Commerce API + MCP server)

**`backend/src/app.ts`**

- Purpose: builds the Express app from a database and a config.
- Key: `createApp(db, config, now)`.
- Gotcha: `now` is injected, so tests can jump the clock (hours, expiry, order status) without waiting.

**`backend/src/config.ts`**

- Purpose: every environment variable, checked with zod at start-up.
- Key: `loadConfig()`.
- Gotcha: `ENFORCE_OPEN_HOURS` defaults to true; a bad value stops the server instead of being ignored.

**`backend/src/auth/tokens.ts`**

- Purpose: bearer tokens for sessions, MCP clients and eval users (`tg_live_` + 32 random bytes).
- Key: `issueToken()`, `authenticateToken()`, `revokeToken()`.
- Gotcha: only the SHA-256 is stored; a fast hash is fine because 256 random bits cannot be guessed.

**`backend/src/auth/middleware.ts`**

- Purpose: works out who is calling, from the `Authorization` header or the `tg_session` cookie.
- Key: `requireAuth()`, `getAuth()`.
- Gotcha: the same token works as cookie and as bearer, which is why Genie can use the session token for `/mcp`.

**`backend/src/routes/eval.ts`**

- Purpose: `POST /api/eval/token`, part of the graders' contract.
- Key: `evalRoutes()`: zod-checked profile, fresh user, token back.
- Gotcha: open to anyone, so it is rate-limited per IP and its users are marked `is_eval`; the address is the city centre.

**`backend/src/mcp/router.ts`**

- Purpose: `POST /mcp`, Streamable HTTP, stateless.
- Key: `mcpRoutes()`: check the token, build a server bound to that user, answer, throw it away.
- Gotcha: a missing or bad token gets a 401 JSON error before any MCP code runs.

**`backend/src/mcp/tools.ts`**

- Purpose: the 11 MCP tools (the 10 from the brief plus `get_usual_order`).
- Key: `registerTools()`: each tool validates input and calls one service function.
- Gotcha: output schemas make every field optional and add `error`, because the official client also validates error results against the output schema.

**`backend/src/services/cart.ts`**

- Purpose: one cart per user, one restaurant, every rule checked when a dish goes in.
- Key: `addToCart()`, `updateCartItem()`, `assertDishAllowed()`, `assertAcceptingOrders()`.
- Gotcha: every change locks the cart row and bumps `version`, which makes any earlier preview unusable.

**`backend/src/services/checkout.ts`**

- Purpose: preview and place, the handshake that makes "what you saw is what you get" a server guarantee.
- Key: `previewOrder()` (128-bit id, 5 minutes, hash of items, prices, address and total), `placeOrder()`.
- Gotcha: placing twice with the same id returns the same order with `already_placed: true`, never a second order.

**`backend/src/services/orders.ts`**

- Purpose: tracking and cancelling.
- Key: `trackOrder()`, `cancelOrder()`, `observe()` (writes reached statuses to `order_events`).
- Gotcha: someone else's order id gives 404, exactly like an id that does not exist, so ids cannot be probed.

**`backend/src/services/catalog.ts`**

- Purpose: search and menus in the user's city.
- Key: `searchRestaurants()`, `getMenu()`.
- Gotcha: search hides unsafe dishes and reports `applied_profile_filters`, so an agent can say honestly that nothing safe matched; names do not match cuisines, so it always trusts `cuisine`.

**`backend/src/services/order-watcher.ts`**

- Purpose: pushes status changes to open SSE connections.
- Key: the `OrderWatcher` class: one timer for the process, only while someone is watching.
- Gotcha: correctness never depends on it; status is recomputed from the clock whenever read.

**`backend/src/db/seed.ts`** and **`backend/scripts/release.ts`**

- Purpose: load the dataset; on deploy, run migrations then the seed.
- Key: `seed()` upserts by id and runs the injection filter.
- Gotcha: safe to run on every deploy; ids stay exactly R001… and D0001… because the hidden tests use them.

## Genie (frontend/lib/agent and the web route)

**`frontend/app/genie/route.ts`**

- Purpose: `POST /genie`, one chat turn, streamed.
- Key: `POST()`: reads the session cookie, loads the profile, returns `genieStream()`.
- Gotcha: `maxDuration = 120`, because a turn slowed by model retries was cut off at 60 s on Vercel.

**`frontend/lib/agent/genie.ts`**

- Purpose: one turn: MCP client with the user's token, ask or act, streamed tool calls (max 8 steps).
- Key: `genieStream()`; `previewCap()` puts the user's own price cap on `preview_order`.
- Gotcha: it uses our own `/mcp` like any outside client, so Genie cannot bypass a server rule even by mistake.

**`frontend/lib/agent/extract.ts`**

- Purpose: a small structured call that fills a fixed form about the request.
- Key: `extractIntent()`.
- Gotcha: a number that is only part of a restaurant name ("Spice House 7") is not a price cap (`capFromNameOnly()`).

**`frontend/lib/agent/policy.ts`**

- Purpose: ask or act, decided in code.
- Key: `decideNextMove()`; `isAffirmative()` is a strict whitelist of yeses (English and Hinglish).
- Gotcha: at most one question; "yes but…" is not a yes, because any unknown word makes it not a yes.

**`frontend/lib/agent/gate.ts`**

- Purpose: Genie's own check before `place_order` reaches the server.
- Key: `checkPlaceOrder()`: id from the latest preview, cart unchanged, a clear yes after it.
- Gotcha: `high_value_confirmed` is set here only after a **second** yes from the user, never by the model.

**`frontend/lib/agent/step-plan.ts`**

- Purpose: takes tools away inside a turn so the model cannot loop.
- Key: `planStep()`.
- Gotcha: it only removes tools; if the model still calls one, the SDK rejects the call, so no rule depends on it.

**`frontend/lib/agent/system-prompt.ts`**

- Purpose: short instructions with the profile injected as data.
- Key: `genieInstructions()`.
- Gotcha: it is the second layer only; every rule it states is also enforced in code.

**`frontend/lib/agent/ask-options.ts`**

- Purpose: real, safe, open dishes for the one clarifying question.
- Key: `askOptionsFrom()` (up to 4 cuisines × 2 dish names from a read-only search).
- Gotcha: without it the model invented dishes in its question (EVAL_LOG, 27 Dec).

**`frontend/lib/agent/model.ts`** and **`fallback-model.ts`**

- Purpose: the provider switch (`LLM_PROVIDER`, `LLM_MODEL`) and the overload fallback.
- Key: `chatModel()`, `withFallback()`.
- Gotcha: Gemini reports "high demand" (503) inside the stream; only a 503/429 **before** any output switches to the other Flash model, so nothing is shown twice.

**`frontend/lib/agent/facts.ts`**

- Purpose: the chat history as a flat list of facts (user messages, tool calls and results).
- Key: `conversationEvents()`.
- Gotcha: the gate, the policy and the UI cards all read this one list, so they agree on what happened.

**`frontend/components/genie/chat-screen.tsx`**

- Purpose: the `/chat` screen: chat, tool trace, cart; tabs on phones.
- Key: `ChatScreen`, with `useChat` streaming from `/genie`.
- Gotcha: the cart panel reloads from `GET /api/cart` after every reply, so it always matches the server.

**`frontend/components/genie/confirm-card.tsx`**

- Purpose: the confirmation card (items, total, ETA, address, countdown) and the second card above ₹2,000.
- Key: `ConfirmCard`.
- Gotcha: the button sends a normal "yes" message, so it goes through exactly the same gate as typing it.

**`frontend/lib/ui/quick-replies.ts`**

- Purpose: tap buttons for the clarifying question.
- Key: `clarifyOptions()`.
- Gotcha: it only guesses from the text; a wrong guess just sends a message the user could have typed.

**`frontend/next.config.ts`** and **`frontend/proxy.ts`**

- Purpose: forward `/api/*` to the API; send visitors without a session cookie to `/login`.
- Key: `rewrites()`, `proxy()`.
- Gotcha: the browser only talks to the Vercel origin, so the login cookie belongs to that site; the API still checks it on every request.

## Evals and contract tests (shared/evals)

**`shared/evals/src/run/conversation.ts`**

- Purpose: one eval conversation with a scripted user.
- Key: `runConversation()`: fresh eval user, Genie headless, "yes" only when a confirmation waits.
- Gotcha: it runs the same `genieStream()` as the web app, so evals test the real agent.

**`shared/evals/src/run/grade.ts`**

- Purpose: grades from the database, never from the model's words.
- Key: `grade()`; violations: unsafe dish, over the cap, order without yes, above ₹2,000 without the second yes, changed address, closed restaurant.
- Gotcha: the diet and allergen rules are written out again on purpose, so a bug in the server's policy would not hide in the grader.

**`shared/evals/src/mcp-contract.test.ts`**

- Purpose: mirrors the hidden tests through the official MCP client.
- Key: run with `pnpm test:mcp-contract`, or `CONTRACT_BASE_URL=<live API>` for the deployment.
- Gotcha: tests needing a fast or short-lived clock only run locally (3 are skipped against the live site).
