# The Twiggy API + MCP server. Build from the repo root: docker build -t twiggy-api .
FROM node:22-slim

RUN npm install -g pnpm@10.34.10
WORKDIR /app

# Dependencies first, so code changes do not reinstall them.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY shared/core/package.json shared/core/
COPY shared/evals/package.json shared/evals/
RUN pnpm install --frozen-lockfile --prod --filter @twiggy/api...

COPY data data
COPY shared/core shared/core
COPY backend backend

ENV NODE_ENV=production
EXPOSE 4000
WORKDIR /app/backend
# Migrate and seed (both idempotent), then serve. tsx compiles TypeScript at start-up: no build step.
CMD ["pnpm", "start:prod"]
