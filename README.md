# Twiggy Genie

Food ordering that AI assistants can use safely: a commerce API, an MCP server, and Genie, a chat
agent that uses the same MCP tools as any outside assistant.

**Status:** phase 1 of 7 (data, safety rules, accounts, tokens). The MCP server and Genie are not
built yet.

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

## Layout

| Path            | What it holds                                                             |
| --------------- | ------------------------------------------------------------------------- |
| `packages/core` | Rules without I/O: diet, allergens, ETA, hours, pricing, injection filter |
| `apps/api`      | Express API, database schema, migrations, seed                            |
| `data`          | The contest dataset, unchanged                                            |
| `CLAUDE.md`     | The build specification                                                   |
