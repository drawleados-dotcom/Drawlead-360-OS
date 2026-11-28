#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Builds ready-to-run releases on the deploy runner (a GitHub Actions runner
# installed on the VPS, outside Docker: deploy/setup-runner.sh).
#
#   BUILD_API=true BUILD_WEB=true NEXT_PUBLIC_API_URL=https://app.example.com/api \
#     bash deploy/build.sh
#
# out/api  NestJS dist + compiled seed/RLS scripts + prisma/ + production-only
#          node_modules, with the Prisma client generated for Debian/OpenSSL 3
#          (the runtime image in deploy/runtime.Dockerfile).
# out/web  Next.js standalone server (apps/web/server.js) + its static assets.
#
# Compile only: no type-checking or linting, to keep deploys fast.
#
# The two apps build in parallel; each one's log is printed when it finishes.
# Needs: pnpm install already run. Linux only.
# DEPLOY_CACHE=<dir> (set by the workflow) keeps the API's production
# node_modules between deploys.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
cd "$(dirname "$0")/.."

BUILD_API=${BUILD_API:-true}
BUILD_WEB=${BUILD_WEB:-true}
OUT=${OUT:-$PWD/out}
COMMIT=$(git rev-parse HEAD)
export PRISMA_HIDE_UPDATE_MESSAGE=1 NEXT_TELEMETRY_DISABLED=1

rm -rf "$OUT"
mkdir -p "$OUT/logs"

build_api() {
  local src=apps/api dst="$OUT/api"
  # The generated client must exist first: decorator metadata refers to its types.
  pnpm --filter @drawlead/api exec prisma generate
  # Compile only, no type-check (about 3x faster). Emits the same JS as `nest build`.
  rm -rf "$src/dist" "$src/dist-scripts"
  pnpm --filter @drawlead/api exec tsc -p tsconfig.build.json --noCheck --incremental false --declaration false
  pnpm --filter @drawlead/api exec tsc -p tsconfig.scripts.json --noCheck

  # Production dependencies only (no jest / ts-node / nest cli), then keep just
  # what runs on the server. With DEPLOY_CACHE set, they are reused until the
  # lockfile or the API's package.json changes.
  local deps_key cached
  deps_key=$(cat pnpm-lock.yaml "$src/package.json" | sha256sum | cut -c1-16)
  cached=${DEPLOY_CACHE:+$DEPLOY_CACHE/api-deps-$deps_key}
  if [ -n "$cached" ] && [ -d "$cached/node_modules" ]; then
    mkdir -p "$dst" && cp -a "$cached/." "$dst/"
    echo "reused production node_modules ($deps_key)"
  else
    pnpm --filter @drawlead/api deploy --prod "$dst"
    find "$dst" -mindepth 1 -maxdepth 1 ! -name node_modules ! -name package.json -exec rm -rf {} +
    if [ -n "$cached" ]; then
      rm -rf "$DEPLOY_CACHE"/api-deps-* && mkdir -p "$cached"
      cp -a "$dst/." "$cached/"
    fi
  fi
  cp -a "$src/dist" "$src/dist-scripts" "$src/prisma" "$dst/"
  # seed.js and apply-rls.js read these from next to themselves (__dirname).
  cp -a "$src/prisma/rls.sql" "$src/prisma/data" "$dst/dist-scripts/prisma/"
  (cd "$dst" && ./node_modules/.bin/prisma generate)

  # The runtime image is Debian with OpenSSL 3: fail here, not on the server,
  # if the engines for it are missing.
  local engine
  for engine in libquery_engine-debian-openssl-3.0.x.so.node schema-engine-debian-openssl-3.0.x; do
    if [ -z "$(find "$dst/node_modules/.pnpm" -name "$engine" -print -quit)" ]; then
      echo "Prisma engine $engine is missing from the API bundle" >&2
      return 1
    fi
  done

  echo "$COMMIT" > "$dst/.commit"
  # Fingerprint of everything migrate / RLS / seed depend on. The VPS skips the
  # database step when this (and .env.production) is unchanged.
  (cd "$dst" && find prisma dist-scripts -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) \
    | sha256sum | cut -d' ' -f1 > "$dst/.db-hash"
}

build_web() {
  local src=apps/web dst="$OUT/web"
  if [ -z "${NEXT_PUBLIC_API_URL:-}" ]; then
    echo "NEXT_PUBLIC_API_URL must be set: it is baked into the browser bundle" >&2
    return 1
  fi
  # Each line is stamped with the seconds since the build started, to show
  # where the time goes.
  local t0=$SECONDS line
  DEPLOY_BUILD=1 pnpm --filter @drawlead/web build | while IFS= read -r line; do
    printf '[%3ss] %s\n' "$((SECONDS - t0))" "$line"
  done

  # Move, don't copy: nothing on the runner needs these after the build.
  mv "$src/.next/standalone" "$dst"
  mv "$src/.next/static" "$dst/apps/web/.next/static"
  if [ -d "$src/public" ]; then cp -a "$src/public" "$dst/apps/web/public"; fi

  echo "$COMMIT" > "$dst/.commit"
  # The VPS compares this with .env.production to know when to rebuild.
  printf '%s\n' "$NEXT_PUBLIC_API_URL" > "$dst/.api-url"
}

# Run each app in its own background subshell so `set -e` applies inside it.
declare -A pid=()
for app in api web; do
  want="BUILD_${app^^}"
  [ "${!want}" = true ] || continue
  (
    set -euo pipefail
    start=$SECONDS
    "build_$app"
    echo "built in $((SECONDS - start))s"
  ) > "$OUT/logs/$app.log" 2>&1 &
  pid[$app]=$!
done

failed=0
for app in api web; do
  [ -n "${pid[$app]:-}" ] || continue
  if wait "${pid[$app]}"; then
    echo "::group::$app — $(tail -n 1 "$OUT/logs/$app.log")"
    cat "$OUT/logs/$app.log"
    echo "::endgroup::"
  else
    failed=1
    echo "::error::$app build failed (log below)"
    cat "$OUT/logs/$app.log"
  fi
done
[ "$failed" = 0 ] || exit 1

for app in api web; do
  [ -d "$OUT/$app" ] && echo "$app release: $(du -sh "$OUT/$app" | cut -f1)"
done
exit 0
