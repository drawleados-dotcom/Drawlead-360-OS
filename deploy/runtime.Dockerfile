# ── Drawlead OS runtime (api + web) ──────────────────────────────────────────
# The app code is NOT baked into this image. GitHub Actions builds each release
# (deploy/build.sh) and docker-compose.prod.yml mounts releases/<app>/current
# at /app, so a deploy only swaps a folder and restarts a container.
# This image is built once on the VPS and then comes from Docker's cache.

FROM node:20-slim
# Prisma's query and migration engines load OpenSSL (libssl) at runtime.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
