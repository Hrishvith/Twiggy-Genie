# Twiggy Genie

Food ordering that AI assistants can use safely: a commerce API, an MCP server, and Genie, a chat
agent that uses the same MCP tools as any outside assistant.

**Status:** phase 2 of 7. Done: data, safety rules, accounts, tokens, search, carts, checkout,
order simulator. Not built yet: the MCP server (phase 3) and Genie (phase 4).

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

| Path            | What it holds                                                             |
| --------------- | ------------------------------------------------------------------------- |
| `packages/core` | Rules without I/O: diet, allergens, ETA, hours, pricing, injection filter |
| `apps/api`      | Express API, database schema, migrations, seed                            |
| `data`          | The contest dataset, unchanged                                            |
| `CLAUDE.md`     | The build specification                                                   |
