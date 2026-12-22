# Twiggy Genie

Food ordering that AI assistants can use safely: a commerce API, an MCP server, and Genie, a chat
agent that uses the same MCP tools as any outside assistant.

**Status:** phase 3 of 7. Done: data, safety rules, accounts, tokens, search, carts, checkout,
order simulator, MCP server. Not built yet: Genie, the chat agent (phase 4).

## Run locally

Needs Node 22.12 or newer. No Docker and no Postgres install: a local Postgres comes with the
dependencies.

```bash
npm install -g pnpm@10
pnpm install
cp .env.example .env
pnpm db:local start   # stop it later with: pnpm db:local stop
pnpm db:migrate
pnpm db:seed          # safe to run again
pnpm dev:api          # http://localhost:4000
```

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`. The API tests start their own temporary
Postgres, or use `TEST_DATABASE_URL` if it is set.

## Get a test token

Each call creates a fresh user with this profile. No login needed.

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# {"token":"tg_live_..."}

curl http://localhost:4000/api/me -H "Authorization: Bearer tg_live_..."
```

- `diet` (required): `veg`, `jain`, `eggetarian` or `nonveg`.
- `allergens`: `dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`. Everyday words
  such as `milk`, `prawns` or `nuts` also work. Any other word gives a 400, because the menu data
  has no such label and silently ignoring it would be unsafe.
- `city`: Bengaluru (default), Mumbai, Delhi, Hyderabad, Chennai or Pune.
- `budget`: whole rupees, optional.

## MCP server

`POST /mcp` with `Authorization: Bearer <token>` (Streamable HTTP, stateless). Get a token as
shown above. Client setup for MCP Inspector, Cursor and Claude Desktop: [docs/CONNECT.md](docs/CONNECT.md).

| Tool                 | What it does                                                         |
| -------------------- | -------------------------------------------------------------------- |
| `search_restaurants` | Restaurants and dishes in the user's city, unsafe dishes left out    |
| `get_menu`           | A menu with `safe_for_you` and `blocked_reasons` per dish            |
| `add_to_cart`        | Add a dish by id; refuses diet, allergen and closed-restaurant cases |
| `view_cart`          | Items, total, ETA, warnings                                          |
| `update_cart_item`   | Change a quantity ("make it two"); 0 removes                         |
| `clear_cart`         | Empty the cart                                                       |
| `preview_order`      | Summary plus a `confirmation_id` (5 minutes, single use)             |
| `place_order`        | Needs that id; above ₹2,000 also `high_value_confirmed`              |
| `track_order`        | Status and timeline                                                  |
| `cancel_order`       | Only while PLACED or ACCEPTED                                        |

Every tool has typed input and output schemas. Errors come back as `isError: true` with
`structuredContent: {"error": {"code", "message", "hint"}}`. The declared output schemas make
every top-level field optional and add `error`, because the official TypeScript client checks
error results against the output schema too.

Contract tests (what the hidden tests are likely to check), through the official MCP client:

```bash
pnpm test:mcp-contract                                     # local, own test database
CONTRACT_BASE_URL=https://your-api pnpm test:mcp-contract  # the live deployment
```

Deploying: [docs/DEPLOY.md](docs/DEPLOY.md).

## REST API (for the web app)

All routes need `Authorization: Bearer <token>` or the session cookie. Errors look like
`{"error": {"code", "message", "hint", "details"}}`; `hint` says what a calling agent should do next.

| Route                                | Does                                                        |
| ------------------------------------ | ----------------------------------------------------------- |
| `POST /api/restaurants/search`       | Search in the user's city; hides dishes unsafe for the user |
| `GET /api/restaurants/:id/menu`      | Menu with `safe_for_you` and `blocked_reasons` per dish     |
| `GET /api/cart`                      | Current cart, totals, ETA, warnings                         |
| `POST /api/cart/items`               | Add `{dish_id, quantity, replace_cart}`                     |
| `PATCH /api/cart/items/:dishId`      | Set `{quantity}`; 0 removes                                 |
| `DELETE /api/cart`                   | Empty the cart                                              |
| `POST /api/orders/preview`           | `{max_total?}`; returns a `confirmation_id` valid 5 minutes |
| `POST /api/orders`                   | `{confirmation_id, high_value_confirmed?}`                  |
| `GET /api/orders`, `/latest`, `/:id` | Order list, latest order, one order with its timeline       |
| `POST /api/orders/:id/cancel`        | Only while PLACED or ACCEPTED                               |
| `GET /api/orders/:id/stream`         | Live status as Server-Sent Events                           |

## Settings worth knowing

- `ENFORCE_OPEN_HOURS` (default `false`): restaurants with `is_open: false` never take orders.
  With `true`, ordering outside a restaurant's `open_hours` (Indian time) is refused as well, for
  example the 18:00-02:00 restaurants at 14:00. Off by default so the API behaves the same at any
  hour; search and menus always report `open_now` and `opens_at` truthfully either way.
- `SIM_SPEED` (default `1`): how fast orders move from PLACED to DELIVERED. `30` is good for demos.
- `DELIVERY_FEE` (default `0`): rupees, always included in `total` and in every limit check.

## Layout

| Path             | What it holds                                                             |
| ---------------- | ------------------------------------------------------------------------- |
| `packages/core`  | Rules without I/O: diet, allergens, ETA, hours, pricing, injection filter |
| `apps/api`       | Express API, MCP server, database schema, migrations, seed                |
| `packages/evals` | MCP contract tests (agent evals come in phase 5)                          |
| `docs`           | Connecting MCP clients, deploying                                         |
| `data`           | The contest dataset, unchanged                                            |
| `CLAUDE.md`      | The build specification                                                   |
