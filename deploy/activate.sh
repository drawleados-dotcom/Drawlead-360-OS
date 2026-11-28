#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Runs ON THE VPS as VPS_USER. Puts releases that the deploy runner built and
# rsynced to releases/<app>/<id>/ live. Nothing is built here.
#
#   bash deploy/activate.sh <app-dir> <api-release|-> <web-release|-> [full]
#
# "-" means that app did not change and is left running as it is.
#   1. install the new compose file; make sure the runtime image exists
#   2. point releases/<app>/current at the new release
#   3. migrate + RLS + seed, only if their inputs or .env.production changed
#      (or "full" is passed)
#   4. recreate just the changed containers and health-check them
#   5. on any failure: point back at the previous release and recreate again
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

APP_DIR=$1
API_REL=${2:--}
WEB_REL=${3:--}
FULL=${4:-false}
cd "$APP_DIR"

COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"
T0=$SECONDS
step() { printf '[%3ss] %s\n' "$((SECONDS - T0))" "$*"; }

declare -A NEW=([api]=$API_REL [web]=$WEB_REL) PREV=()
CHANGED=()
for app in api web; do
  if [ "${NEW[$app]}" = - ]; then
    if [ ! -e "releases/$app/current" ]; then
      echo "::error::$app has no live release yet. Re-run the Deploy workflow with 'full' ticked."
      exit 1
    fi
    continue
  fi
  if [ ! -d "releases/$app/${NEW[$app]}" ]; then
    echo "::error::releases/$app/${NEW[$app]} was not uploaded"
    exit 1
  fi
  PREV[$app]=$(readlink "releases/$app/current" 2>/dev/null || true)
  CHANGED+=("$app")
done

# Atomically repoint releases/<app>/current at a release folder.
point() {
  ln -sfn "$2" "releases/$1/.current.tmp"
  mv -Tf "releases/$1/.current.tmp" "releases/$1/current"
}

rollback() {
  echo "::error::$1 — rolling back"
  local app restore=() legacy=()
  for app in "${CHANGED[@]}"; do
    $COMPOSE logs --tail 60 "$app" 2>/dev/null || true
    if [ -n "${PREV[$app]:-}" ]; then
      point "$app" "${PREV[$app]}"
      restore+=("$app")
    else
      legacy+=("$app")
    fi
  done
  if [ ${#restore[@]} -gt 0 ]; then
    $COMPOSE up -d --no-deps --force-recreate "${restore[@]}" || true
    echo "Restored previous release of: ${restore[*]}"
  fi
  # First deploy with this pipeline: go back to the images the old
  # build-on-the-server setup left behind.
  if [ ${#legacy[@]} -gt 0 ] && [ -f docker-compose.legacy.yml ]; then
    docker compose -f docker-compose.legacy.yml --env-file .env.production \
      up -d --no-build --no-deps --force-recreate "${legacy[@]}" || true
    echo "Restored the previous (server-built) containers of: ${legacy[*]}"
  fi
  exit 1
}

# ── 1. Compose file + runtime image ──────────────────────────────────────────
if [ ! -e releases/api/current ] && [ -f docker-compose.prod.yml ] && [ ! -f docker-compose.legacy.yml ]; then
  # First deploy with this pipeline: keep the old compose file so a failed
  # switch can fall back to the old containers.
  cp docker-compose.prod.yml docker-compose.legacy.yml
fi
if [ -f .incoming/docker-compose.prod.yml ]; then
  mv -f .incoming/docker-compose.prod.yml docker-compose.prod.yml
fi
# Rebuilding the image (even from cache) costs ~2s, so only do it when the
# Dockerfile changed. The image is labelled with the hash of the Dockerfile it came from.
rt_hash=$(sha256sum deploy/runtime.Dockerfile | cut -c1-16)
if [ "$(docker image inspect -f '{{ index .Config.Labels "drawlead.dockerfile" }}' drawlead-runtime:node20 2>/dev/null || true)" != "$rt_hash" ]; then
  docker build -q --label "drawlead.dockerfile=$rt_hash" -t drawlead-runtime:node20 -f deploy/runtime.Dockerfile deploy >/dev/null
  step "runtime image rebuilt"
else
  step "runtime image ready"
fi

# ── 2. Switch ────────────────────────────────────────────────────────────────
for app in "${CHANGED[@]}"; do
  point "$app" "${NEW[$app]}"
  step "$app → ${NEW[$app]} (was ${PREV[$app]:-none})"
done

# ── 3. Database ──────────────────────────────────────────────────────────────
db_hash=$({ cat releases/api/current/.db-hash; sha256sum < .env.production; } | sha256sum | cut -d' ' -f1)
if [ "$FULL" = true ] || [ "$(cat .db-applied 2>/dev/null || true)" != "$db_hash" ]; then
  step "database: migrate + RLS + seed"
  $COMPOSE run --rm -T api sh -c \
    './node_modules/.bin/prisma migrate deploy && node dist-scripts/prisma/apply-rls.js && node dist-scripts/prisma/seed.js' \
    || rollback "database step failed"
  echo "$db_hash" > .db-applied
else
  step "database: unchanged, skipped"
fi

# ── 4. Restart what changed, then health-check ───────────────────────────────
if [ ${#CHANGED[@]} -gt 0 ]; then
  step "restarting: ${CHANGED[*]}"
  $COMPOSE up -d --no-deps --force-recreate "${CHANGED[@]}" || rollback "could not start ${CHANGED[*]}"
fi
# Applies compose-file or .env.production edits to anything else (usually a no-op).
$COMPOSE up -d --remove-orphans || rollback "docker compose up failed"

probe() {
  case $1 in
    api) url=http://127.0.0.1:4000/api/health ;;
    web) url=http://127.0.0.1:3000/ ;;
  esac
  if command -v curl >/dev/null 2>&1; then
    body=$(curl -fsS --max-time 3 "$url" 2>/dev/null) || return 1
  else
    body=$($COMPOSE exec -T "$1" node -e \
      "fetch(process.argv[1]).then(async r=>{if(!r.ok)process.exit(1);process.stdout.write(await r.text())}).catch(()=>process.exit(1))" \
      "${url/127.0.0.1/localhost}" 2>/dev/null) || return 1
  fi
  [ "$1" != api ] || [[ $body == *'"status":"ok"'* ]]
}
for app in api web; do
  healthy=0
  for _ in $(seq 1 120); do
    if probe "$app"; then healthy=1; break; fi
    sleep 0.5
  done
  [ "$healthy" = 1 ] || rollback "$app did not become healthy"
  step "$app healthy"
done

# ── 5. Tidy up: keep the 5 newest releases per app ───────────────────────────
for app in api web; do
  live=$(readlink "releases/$app/current")
  find "releases/$app" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%f\n' \
    | sort -r | tail -n +6 \
    | while read -r old; do [ "$old" = "$live" ] || rm -rf "releases/$app/$old"; done
done
docker image prune -f >/dev/null

step "live: api $(cut -c1-7 releases/api/current/.commit) · web $(cut -c1-7 releases/web/current/.commit)"
