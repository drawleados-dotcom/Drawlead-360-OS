#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Opens / closes the shared SSH connection ("ssh vps") used by the workflows.
#
#   VPS_HOST=… VPS_USER=… VPS_SSH_KEY=… [VPS_PORT=22] bash deploy/ci-ssh.sh open
#   bash deploy/ci-ssh.sh close
#
# The private key is on disk only between "open" and "close". The deploy
# workflow closes the connection before `pnpm install` and the build run, so
# third-party package scripts never see the key, which matters on the
# persistent self-hosted runner.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

case ${1:-} in
  open)
    install -m 700 -d ~/.ssh
    printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' > ~/.ssh/deploy_key
    chmod 600 ~/.ssh/deploy_key
    cat > ~/.ssh/config <<EOF
Host vps
  HostName $VPS_HOST
  Port ${VPS_PORT:-22}
  User $VPS_USER
  IdentityFile ~/.ssh/deploy_key
  IdentitiesOnly yes
  StrictHostKeyChecking accept-new
  ControlMaster auto
  ControlPath ~/.ssh/cm-%C
  ControlPersist 15m
  ServerAliveInterval 20
EOF
    ssh vps true
    ;;
  close)
    ssh -O exit vps 2>/dev/null || true
    rm -f ~/.ssh/deploy_key
    ;;
  *)
    echo "usage: $0 open|close" >&2
    exit 2
    ;;
esac
