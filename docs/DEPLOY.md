# Deploying

What runs live (see the links in the README):

| Piece            | Host                                    | Plan                         |
| ---------------- | --------------------------------------- | ---------------------------- |
| Postgres         | Neon, Singapore (`aws-ap-southeast-1`)  | free                         |
| API + MCP server | Render web service (Docker), Singapore  | free, kept awake by a pinger |
| Genie web app    | Vercel, functions in Singapore (`sin1`) | Hobby (free)                 |

Both Render and Vercel deploy automatically on every push to `main`.

## 1. Database (Neon)

1. Create a project at neon.tech. Region: **AWS Asia Pacific (Singapore)**. Leave Neon Auth off
   (the app has its own accounts).
2. **Connect** → turn **connection pooling off** → copy the connection string. Use the
   **direct** one (host without `-pooler`): migrations need it. It ends with `?sslmode=require`.

Nothing else: the `pg_trgm` extension, tables and data are created by the release step below.

## 2. API + MCP server (Render)

1. render.com → **New → Web Service** → this GitHub repo. Language **Docker** (it finds the
   `Dockerfile` at the root), branch `main`, region **Singapore**, instance type **Free**.
2. Environment variables:

   | Variable             | Value                                       |
   | -------------------- | ------------------------------------------- |
   | `DATABASE_URL`       | the Neon connection string                  |
   | `NODE_ENV`           | `production`                                |
   | `TRUST_PROXY`        | `1`                                         |
   | `ENFORCE_OPEN_HOURS` | `false` live (see the README's limitations) |
   | `SIM_SPEED`          | `1` (or `30` for fast tracking in demos)    |

   Render sets `PORT` itself.

3. **Advanced → Health Check Path:** `/healthz`.

Every deploy runs `scripts/release.ts` first (migrations, then the seed; both safe to repeat),
then starts the server. `/healthz` queries the database, so a deploy that cannot reach Neon
never goes live. The logs end with `Release ready: 120 restaurants, 3000 dishes.` and
`API listening on …`.

### Keep it awake

Render's free instance sleeps after 15 minutes without traffic and takes about a minute to wake,
which could fail a grader's first request. An UptimeRobot (free) **HTTP(s)** monitor on
`https://<render-domain>/healthz` every **5 minutes** keeps it awake, and keeps Neon awake too,
because the health check queries the database. It also emails if the API goes down.

### Railway instead

Also works, always on without a pinger (Hobby plan, paid): New Project → Deploy from GitHub repo.
Railway finds `railway.json` and builds the `Dockerfile`; same variables; Settings → Networking →
Generate Domain.

## 3. Web app (Vercel)

1. vercel.com → **Add New → Project** → import this repo.
2. **Root Directory: `frontend`**. Framework preset: Next.js. Leave the build commands as they are
   (Vercel finds the pnpm workspace).
3. Environment variables:

   | Variable                       | Value                              |
   | ------------------------------ | ---------------------------------- |
   | `API_URL`                      | `https://<render-domain>` (no `/`) |
   | `NEXT_PUBLIC_MCP_URL`          | `https://<render-domain>/mcp`      |
   | `LLM_PROVIDER`                 | `google`                           |
   | `LLM_MODEL`                    | `gemini-flash-lite-latest`         |
   | `GOOGLE_GENERATIVE_AI_API_KEY` | a Gemini API key                   |

4. Deploy. Then **Settings → Functions → Function Region → Singapore (sin1)** and redeploy, so
   Genie's tool calls stay close to the API and the database.

A changed environment variable only takes effect after a redeploy (Deployments → ⋯ → Redeploy).
`/genie` may run up to 120 s (`maxDuration` in `frontend/app/genie/route.ts`; Hobby allows 300).

## 4. Check the live deployment

```bash
curl https://<render-domain>/healthz                      # {"ok":true}
CONTRACT_BASE_URL=https://<render-domain> pnpm test:mcp-contract
```

The contract tests then run against the live server (3 tests that need a fast clock are
skipped). If they fail only from your own computer with "Invalid character in chunk size", see
the antivirus note in `docs/CONNECT.md`, or run them from GitHub Actions or another machine.

Then connect MCP Inspector to `https://<render-domain>/mcp` (`docs/CONNECT.md`) and do the full
flow once by hand.
