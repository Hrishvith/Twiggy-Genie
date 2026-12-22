# The Twiggy API + MCP server. Build from the repo root: docker build -t twiggy-api .
FROM node:22-slim

RUN npm install -g pnpm@10.34.10
WORKDIR /app

# Dependencies first, so code changes do not reinstall them.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/evals/package.json packages/evals/
RUN pnpm install --frozen-lockfile --prod --filter @twiggy/api...

COPY data data
COPY packages/core packages/core
COPY apps/api apps/api

ENV NODE_ENV=production
EXPOSE 4000
WORKDIR /app/apps/api
# Migrate and seed (both idempotent), then serve. tsx compiles TypeScript at start-up: no build step.
CMD ["pnpm", "start:prod"]
