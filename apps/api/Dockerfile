# ── Drawlead OS API (NestJS + Prisma) ────────────────────────────────────────
# Multi-stage build for a pnpm monorepo. Build context = repo root.

FROM node:20-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
# Prisma needs openssl on Debian slim.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

# ── Install deps + build ─────────────────────────────────────────────────────
FROM base AS build
# Workspace manifests first (better layer caching).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
# Source.
COPY apps/api apps/api
RUN pnpm --filter @drawlead/api exec prisma generate \
 && pnpm --filter @drawlead/api build

# ── Runtime ──────────────────────────────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production
# Copy the whole built workspace (includes node_modules + generated client).
COPY --from=build /app /app
WORKDIR /app/apps/api
EXPOSE 4000
# Apply pending migrations, then boot the API.
CMD ["sh", "-lc", "pnpm exec prisma migrate deploy && node dist/main.js"]
