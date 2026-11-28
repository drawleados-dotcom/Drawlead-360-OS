# ─────────────────────────────────────────────────────────────────────────────
# Runs ON THE VPS, piped in over SSH by .github/workflows/deploy.yml:
#
#   ssh vps "bash -s -- <app-dir>" < deploy/remote-state.sh
#
# Prepares the folders a deploy needs and prints what is live as key=value
# lines (they go into $GITHUB_OUTPUT), so the runner only rebuilds what changed.
# Messages for humans go to stderr.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
APP_DIR=$1
mkdir -p "$APP_DIR/releases/api" "$APP_DIR/releases/web" "$APP_DIR/.incoming"
cd "$APP_DIR"

if [ ! -f .env.production ]; then
  echo "::error::$APP_DIR/.env.production is missing. Create it from .env.production.example (DEPLOY.md step 3), then re-run this workflow." >&2
  exit 1
fi

if ! command -v rsync >/dev/null 2>&1; then
  if [ "$(id -u)" = 0 ] && command -v apt-get >/dev/null 2>&1; then
    echo "Installing rsync on the VPS (one time)…" >&2
    export DEBIAN_FRONTEND=noninteractive
    # </dev/null: this script itself arrives on stdin.
    apt-get update -qq </dev/null >&2 && apt-get install -y -qq rsync </dev/null >&2
  else
    echo "::error::rsync is not installed on the VPS. Run: sudo apt-get install -y rsync" >&2
    exit 1
  fi
fi

# NEXT_PUBLIC_API_URL as compose reads a plain KEY=value line: optional quotes,
# optional trailing " # comment". The web bundle is built with this value.
api_url=$(sed -n 's/^[[:space:]]*NEXT_PUBLIC_API_URL[[:space:]]*=//p' .env.production | tail -n 1 \
  | tr -d '\r' \
  | sed -e 's/[[:space:]]#.*$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
        -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/")
echo "api_url=$api_url"

for app in api web; do
  if [ -d "releases/$app/current" ]; then
    echo "${app}_live=true"
    echo "${app}_commit=$(cat "releases/$app/current/.commit" 2>/dev/null || true)"
  else
    echo "${app}_live=false"
    echo "${app}_commit="
  fi
done
echo "web_api_url=$(cat releases/web/current/.api-url 2>/dev/null || true)"
