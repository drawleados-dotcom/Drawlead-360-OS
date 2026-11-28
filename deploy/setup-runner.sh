#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Installs the deploy runner ON THE VPS. Run it once as root (again to repair or
# reinstall), with a registration token from GitHub → repo Settings → Actions →
# Runners → New self-hosted runner (the value after --token; it expires in 1h):
#
#   bash setup-runner.sh                      # asks for the token
#   RUNNER_TOKEN=<token> bash setup-runner.sh
#
# Registers a GitHub Actions runner named and labelled "drawlead-vps" (what
# .github/workflows/deploy.yml runs on) as a systemd service under the
# unprivileged user "ghrunner", with Node 24 + pnpm for builds. The runner keeps
# node_modules and the Next.js cache between deploys, which is what makes them
# fast. Builds run at low CPU/disk priority and are the first thing the kernel
# kills if memory runs out, so the live site stays up. The runner never gets
# root: deploys activate releases over SSH as VPS_USER.
#
# Optional: REPO_URL, RUNNER_VERSION (default: latest), NODE_MAJOR (default 24).
# ─────────────────────────────────────────────────────────────────────────────

main() {
  set -euo pipefail
  local user=ghrunner dir=/opt/actions-runner node_dir=/opt/node name=drawlead-vps
  local repo_url=${REPO_URL:-https://github.com/drawleados-dotcom/Drawlead-360-OS}
  local node_major=${NODE_MAJOR:-24} pnpm_version=9.15.0 version=${RUNNER_VERSION:-}

  [ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
  : "${RUNNER_TOKEN:?RUNNER_TOKEN is empty}"
  export DEBIAN_FRONTEND=noninteractive

  local arch
  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) echo "unsupported CPU: $(uname -m)"; exit 1 ;;
  esac
  local ram_mb
  ram_mb=$(free -m | awk '/^Mem/{print $2}')
  echo "== VPS: $(nproc) vCPU, ${ram_mb} MB RAM, $(df -h / | awk 'NR==2{print $4}') disk free"
  if [ "$ram_mb" -lt 3500 ]; then
    echo "!! Under 4 GB RAM: the Next.js build may run out of memory next to the live site."
  fi

  echo "== packages"
  apt-get update -qq
  apt-get install -y -qq git rsync curl tar xz-utils ca-certificates openssh-client >/dev/null

  echo "== user $user"
  id -u "$user" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$user"

  echo "== Node $node_major + pnpm $pnpm_version"
  local base=https://nodejs.org/dist/latest-v$node_major.x tarball sum
  read -r sum tarball < <(curl -fsSL "$base/SHASUMS256.txt" | grep " node-v[0-9.]*-linux-$arch.tar.xz$") || true
  [ -n "${tarball:-}" ] || { echo "could not find Node $node_major for linux-$arch at $base"; exit 1; }
  if [ "$("$node_dir/bin/node" --version 2>/dev/null)" != "$(echo "$tarball" | sed 's/^node-\(v[0-9.]*\)-.*/\1/')" ]; then
    curl -fsSL -o "/tmp/$tarball" "$base/$tarball"
    echo "$sum  /tmp/$tarball" | sha256sum -c --quiet
    rm -rf "$node_dir.tmp" && mkdir -p "$node_dir.tmp"
    tar -xJf "/tmp/$tarball" -C "$node_dir.tmp" --strip-components=1
    rm -rf "$node_dir" "/tmp/$tarball" && mv "$node_dir.tmp" "$node_dir"
  fi
  # pnpm comes from Corepack (the version pinned in package.json). Newer Node
  # releases no longer bundle Corepack, so install it if it is missing.
  if [ ! -x "$node_dir/bin/corepack" ]; then
    PATH="$node_dir/bin:$PATH" npm install -g --silent corepack
  fi
  PATH="$node_dir/bin:$PATH" corepack enable --install-directory "$node_dir/bin"
  runuser -u "$user" -- env PATH="$node_dir/bin:$PATH" HOME="/home/$user" COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    corepack prepare "pnpm@$pnpm_version" --activate
  runuser -u "$user" -- env PATH="$node_dir/bin:$PATH" HOME="/home/$user" COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    bash -c 'echo "node $(node --version), pnpm $(pnpm --version)"'

  if [ -z "$version" ]; then
    version=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest \
      | sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p')
    [ -n "$version" ] || version=2.338.2
  fi
  echo "== runner $version"
  mkdir -p "$dir"
  if [ -f "$dir/.service" ]; then          # reinstall: stop + remove the old service
    (cd "$dir" && ./svc.sh stop && ./svc.sh uninstall) || true
  fi
  if [ "$(cat "$dir/.version" 2>/dev/null)" != "$version" ]; then
    curl -fsSL "https://github.com/actions/runner/releases/download/v$version/actions-runner-linux-$arch-$version.tar.gz" \
      | tar -xz -C "$dir"
    echo "$version" > "$dir/.version"
    "$dir/bin/installdependencies.sh" >/dev/null
  fi
  # Forget any previous local registration; --replace takes over the name on GitHub.
  rm -f "$dir/.runner" "$dir/.credentials" "$dir/.credentials_rsaparams"
  chown -R "$user:$user" "$dir"
  runuser -u "$user" -- bash -c "cd '$dir' && ./config.sh --unattended --replace \
    --url '$repo_url' --token '$RUNNER_TOKEN' --name '$name' --labels '$name' --work _work"

  # Tools for jobs: Node/pnpm first on PATH, no interactive prompts.
  echo "$node_dir/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" > "$dir/.path"
  grep -q '^COREPACK_ENABLE_DOWNLOAD_PROMPT=' "$dir/.env" 2>/dev/null \
    || printf 'COREPACK_ENABLE_DOWNLOAD_PROMPT=0\nNEXT_TELEMETRY_DISABLED=1\n' >> "$dir/.env"
  chown "$user:$user" "$dir/.path" "$dir/.env"

  echo "== service"
  (cd "$dir" && ./svc.sh install "$user")
  local unit
  unit=$(cat "$dir/.service")
  mkdir -p "/etc/systemd/system/$unit.d"
  cat > "/etc/systemd/system/$unit.d/priority.conf" <<'EOF'
[Service]
# Builds yield CPU and disk to the live site (containers run at normal priority),
# and are killed first if the VPS runs out of memory.
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
OOMScoreAdjust=500
EOF
  systemctl daemon-reload
  systemctl restart "$unit"
  sleep 3
  systemctl is-active --quiet "$unit" || { journalctl -u "$unit" -n 40 --no-pager; exit 1; }
  echo "✓ runner '$name' is running ($unit)"
}

if [ -z "${RUNNER_TOKEN:-}" ] && [ -r /dev/tty ]; then
  read -rsp "Runner registration token: " RUNNER_TOKEN </dev/tty && echo
fi
export RUNNER_TOKEN
# Run from a function so the whole script is read before anything executes, and
# with stdin closed so nothing inside can wait for input.
main </dev/null
