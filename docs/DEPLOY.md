# Deploying the API + MCP server

Target: Postgres on **Neon**, the API on **Railway**, always on (no sleeping, so the graders' tests
never hit a cold start). The web app (phase 4) will go on Vercel.

## 1. Database (Neon)

1. Create a project at neon.tech. Pick the region closest to India (Singapore,
   `aws-ap-southeast-1`).
2. Copy the connection string from the dashboard. Use the **direct** one (host without
   `-pooler`): it is simpler and migrations need it. It ends with `?sslmode=require`.

Nothing else: the `pg_trgm` extension, tables and data are created by the release step below.

## 2. API (Railway)

1. Push this repo to GitHub.
2. At railway.com: New Project → Deploy from GitHub repo → this repo. Railway finds
   `railway.json` and builds the `Dockerfile`.
3. Service → Variables:

   | Variable             | Value                          |
   | -------------------- | ------------------------------ |
   | `DATABASE_URL`       | the Neon connection string     |
   | `NODE_ENV`           | `production`                   |
   | `TRUST_PROXY`        | `1`                            |
   | `ENFORCE_OPEN_HOURS` | `true` (see README)            |
   | `SIM_SPEED`          | `1` (or `10` for faster demos) |

   Railway sets `PORT` itself.

4. Settings → Networking → Generate Domain. Settings → Region: pick Singapore, near the database.
5. Check that **Serverless** (app sleeping) is off: it is off by default, and it must stay off.

Every deploy runs `scripts/release.ts` first (migrations, then the seed; both safe to repeat),
then starts the server. Railway only switches traffic once `GET /healthz` answers, and that
route queries the database, so a deploy that cannot reach Neon never goes live.

## 3. Check the live deployment

```bash
curl https://<your-domain>/healthz                      # {"ok":true}
CONTRACT_BASE_URL=https://<your-domain> pnpm test:mcp-contract
```

The contract tests then run against the live server (tests that need a fast clock are skipped).
If they fail only from your own computer with "Invalid character in chunk size", see the
antivirus note in `docs/CONNECT.md`, or run them from GitHub Actions or another machine.

Then connect MCP Inspector to `https://<your-domain>/mcp` (`docs/CONNECT.md`) and do the full
flow once by hand. Record it: the submission asks for a short clip per client.

## Render instead of Railway

Also works: New → Web Service → this repo → Runtime "Docker". Same variables. Use a paid
instance type: the free one sleeps after 15 minutes and wakes slowly. Health check path:
`/healthz`.
