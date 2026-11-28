# Deploying Drawlead OS to a Hostinger VPS (with GitHub CI/CD)

This runs the whole stack with Docker on a single VPS:

```
Internet ── nginx on host (TLS) ──┬── /api/  ──► 127.0.0.1:4000  api  (NestJS, Docker)
                                  └── /      ──► 127.0.0.1:3000  web  (Next.js, Docker)
                                                   │
                                                Postgres (Docker, private)
```

nginx runs on the host (not in Docker) so the same VPS can keep serving other
sites. The api/web containers publish their ports on `127.0.0.1` only.

> **Important:** this needs a **Hostinger VPS** (KVM plan, 2 GB+ RAM), not
> Hostinger *shared* hosting. Shared hosting cannot run Node services, Docker, or
> Postgres. Deploys also build on the VPS (step 6), so give it 4 GB+ RAM.

**How CI/CD works**

| Event                 | Workflow                        | What happens                                                                 |
| --------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| Push / merge → `main` | `.github/workflows/deploy.yml`  | Build on the runner on the VPS, swap the result in, verify health (details below). |
| Manual                | Actions → Deploy → Run workflow | Redeploy the current `main`. Tick **full** to rebuild both apps and re-run migrate + RLS + seed. |

**What a deploy does** (`deploy/build.sh` on the runner, then `deploy/activate.sh`):

1. Compares each app (`apps/api`, `apps/web`) with the commit that is live for it.
   An app with no changes is not rebuilt or restarted: an API-only change leaves
   the website running untouched. Pushes that only touch `*.md` files don't
   deploy at all.
2. Builds what changed on the GitHub Actions runner installed on the VPS
   (step 6). It keeps `node_modules` and the Next.js build cache between
   deploys, so only changed code is recompiled. The API gets production-only
   `node_modules`, the web app a Next.js standalone server. This step only
   compiles: there is no type-check or lint gate, so check types locally
   (`pnpm build`, or your editor) before pushing. A release that crashes on
   start is caught by the health check in step 4.
3. rsyncs it to `releases/<app>/<timestamp>-<sha>/`. Files that didn't change
   are hard-linked from the live release, so usually only a few MB are copied.
4. Points `releases/<app>/current` at the new release. Runs migrate + RLS + seed
   only if the schema, migrations, seed/RLS code or `.env.production` changed.
   Recreates only the changed container and checks `/api/health` and the web root.
5. If anything fails, it points `current` back at the previous release and
   restarts it. The site stays on the last good version.
6. Finally checks `NEXT_PUBLIC_API_URL/health` through the public URL every 5s
   for up to 2 minutes; the run fails if it never answers.

The api/web containers run a small runtime image (`deploy/runtime.Dockerfile`,
Node 20 + OpenSSL) with the release folder mounted at `/app`. Deploys are queued
(never two at once). The last 5 releases per app are kept.

---

## 1. Provision the VPS

1. In hPanel, create a **VPS** (Ubuntu 22.04/24.04). Note its **IP**.
2. SSH in as root and install Docker + compose:

```bash
ssh root@YOUR_VPS_IP
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

3. Open the firewall for web traffic:

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

> Deploying as a non-root user? Add it to the docker group
> (`usermod -aG docker <user>`) and make sure it owns the app folder.

## 2. Create the app folder

No `git clone` needed: each deploy uploads the built apps into it. The VPS also
needs `rsync` (`apt-get install -y rsync`). The first deploy installs it if
`VPS_USER` is root.

```bash
mkdir -p /opt/drawlead-os
```

## 3. Configure production env

Copy the template up from your machine (run this locally, in the project folder):

```bash
scp .env.production.example root@YOUR_VPS_IP:/opt/drawlead-os/.env.production
```

Then edit it on the VPS (`nano /opt/drawlead-os/.env.production`) and set at minimum:

- `POSTGRES_PASSWORD` — a strong password.
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` — run `openssl rand -base64 48` for each.
- `CORS_ORIGIN` and `NEXT_PUBLIC_API_URL` — your public URL
  (e.g. `https://app.yourdomain.com` and `https://app.yourdomain.com/api`).
- `HEALTH_DATA_KEY` — run `openssl rand -base64 32`; back it up separately.
- `SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD` — your platform admin login.
- `SEED_DEMO` — `false` for real customers; `true` creates the two demo logins
  (password `Demo123!`).

This file stays on the server only: it is git-ignored and never uploaded. The deploy
workflow reads only `NEXT_PUBLIC_API_URL` from it, because the web build bakes that
value in.

## 4. Domain + HTTPS (nginx on the host)

Create a DNS **A record**: `app` → `YOUR_VPS_IP`. Then add an nginx site
(`/etc/nginx/sites-available/app.yourdomain.com`, symlinked into `sites-enabled/`):

```nginx
server {
    listen 80;
    server_name app.yourdomain.com;

    # The API accepts up to 12 MB (page HTML uploads); nginx's default is 1 MB.
    client_max_body_size 12m;

    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
nginx -t && systemctl reload nginx
apt install -y certbot python3-certbot-nginx   # once
certbot --nginx -d app.yourdomain.com          # adds the 443 block + auto-renewal
```

## 5. Connect GitHub Actions to the VPS

On the VPS, create a key that GitHub Actions will use to SSH in:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "github-actions-deploy"
cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys
cat ~/.ssh/github_deploy          # <- copy this PRIVATE key (all lines)
```

In GitHub → repo **Settings → Secrets and variables → Actions → New repository
secret**, add:

| Secret        | Value                                          |
| ------------- | ---------------------------------------------- |
| `VPS_HOST`    | your VPS IP                                    |
| `VPS_USER`    | `root` (or your docker-group user)             |
| `VPS_SSH_KEY` | the **private** key printed above              |
| `VPS_APP_DIR` | `/opt/drawlead-os` (optional, this is default) |
| `VPS_PORT`    | `22` (optional)                                |

Or with the GitHub CLI (`gh auth login` first):

```bash
gh secret set VPS_HOST --body "YOUR_VPS_IP"
gh secret set VPS_USER --body "root"
gh secret set VPS_SSH_KEY < path/to/github_deploy
```

## 6. Install the deploy runner on the VPS

Deploys run on a GitHub Actions runner on the VPS (label `drawlead-vps`), not on
GitHub's machines. `deploy/setup-runner.sh` installs it as the unprivileged user
`ghrunner`, with Node 24 + pnpm, as a systemd service at low CPU/disk priority.
The runner never gets root: releases are activated over SSH with `VPS_SSH_KEY`,
which is only on disk while the job is connected (not during `pnpm install` or
the build).

1. A **repo admin**: GitHub → repo **Settings → Actions → Runners → New
   self-hosted runner** → Linux. Copy the token from the
   `./config.sh --url … --token <TOKEN>` line (it expires after 1 hour).
2. From your machine, in the project folder:

   ```bash
   scp deploy/setup-runner.sh root@YOUR_VPS_IP:/root/
   ssh -t root@YOUR_VPS_IP "bash /root/setup-runner.sh"   # paste the token when asked
   ```

   It ends with `✓ runner 'drawlead-vps' is running`, and the runner shows as
   **Idle** under Settings → Actions → Runners.

Run the same two commands again (with a new token) to repair or reinstall it.
Status: `systemctl status 'actions.runner.*'`. Remove it:
`cd /opt/actions-runner && ./svc.sh stop && ./svc.sh uninstall`, then delete the
runner under **Settings → Actions → Runners**.

## 7. First deploy

GitHub → **Actions → Deploy → Run workflow** (or just push to `main`). The first run
takes longest (fresh `node_modules`, no build cache, both apps copied in full). When it's green, visit
`https://app.yourdomain.com` (or `http://YOUR_VPS_IP`). API health: `/api/health`.

From then on: **every push to `main` deploys automatically.** There is no separate
build check, so run `pnpm build` locally if you want to catch type errors before
they go live.

---

## Operations

```bash
cd /opt/drawlead-os
COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"
$COMPOSE ps                 # status
$COMPOSE logs -f api        # API logs
$COMPOSE logs -f web        # Web logs
tail -f /var/log/nginx/error.log   # TLS / proxy logs (nginx on the host)
$COMPOSE restart api        # restart a service
$COMPOSE down               # stop everything (data persists in the volume)
```

**What is live:**

```bash
ls -l releases/api/current releases/web/current     # -> releases/<app>/<timestamp>-<sha>
cat releases/api/current/.commit releases/web/current/.commit
```

**Re-run migrate + RLS + seed by hand** (the deploy does this when needed):

```bash
$COMPOSE run --rm api sh -c "./node_modules/.bin/prisma migrate deploy && node dist-scripts/prisma/apply-rls.js && node dist-scripts/prisma/seed.js"
```

**Roll back:**
- Fastest (seconds, on the VPS): point `current` at an earlier release and recreate it:
  ```bash
  ls releases/web                                   # pick one
  ln -sfn <release> releases/web/current && $COMPOSE up -d --no-deps --force-recreate web
  ```
- Or GitHub → Actions → pick the last good **Deploy** run → *Re-run all jobs*.

Database migrations are not rolled back either way.

**After the first deploy with this pipeline**, the old server-built images and
source checkout are no longer used. Once the new setup is running fine, you can
free the space:

```bash
docker image rm drawlead-360-os-api drawlead-360-os-web 2>/dev/null; docker image prune -f
rm -rf apps scripts .git docker-compose.legacy.yml   # old checkout, not used any more
```

**Database backup:**

```bash
$COMPOSE exec -T db pg_dump -U drawlead drawlead_os > backup_$(date +%F).sql
```

**Env changes:** edit `.env.production` on the VPS, then re-run the Deploy workflow.
It notices the change: the API restarts with the new values and seed runs again.
If `NEXT_PUBLIC_API_URL` changed, the web app is rebuilt.

## Updating the industry directory

Edit `scripts/generate-industries.mjs`, run `node scripts/generate-industries.mjs`,
commit, and push — the deploy re-seeds (idempotent upserts).

## Security hardening (recommended before real customers)

The app currently connects to Postgres as the owner role (RLS is transparent). To
enforce database-level tenant isolation, create the non-owner `drawlead_app` role
(`pnpm run db:rls` already creates it) and point the API's `DATABASE_URL` at it,
keeping `DIRECT_DATABASE_URL` on the owner for migrations. See
[docs/security.md](docs/security.md).

## Troubleshooting

- **Deploy job stays "Waiting for a runner to pick up this job"** → the VPS runner
  is offline. On the VPS: `systemctl status 'actions.runner.*'`, then
  `systemctl restart 'actions.runner.*'`, or reinstall it (step 6). The queued
  deploy starts as soon as the runner is back.
- **Deploy job: `.env.production is missing`** → do step 3, then re-run the workflow.
- **Deploy job: `missing server host` / "Missing repository secret(s)"** → the
  secrets from step 5 aren't set as **repository secrets**. Check they're on the
  *Secrets* tab (not *Variables*), not only under an Environment, and named exactly
  `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`.
- **Deploy job: `ssh: handshake failed` / `unable to authenticate`** → `VPS_SSH_KEY`
  must be the full *private* key (including the `-----BEGIN/END-----` lines) and its
  `.pub` must be in `~/.ssh/authorized_keys` for `VPS_USER`.
- **Deploy job: `api did not become healthy — rolling back`** → the previous release
  is back up. The job prints the last 60 log lines. Usually the cause is a bad
  `.env.production` value, or `POSTGRES_PASSWORD` was changed after the database
  volume was first created.
- **Deploy job: `rsync is not installed on the VPS`** → `apt-get install -y rsync`
  on the VPS, then re-run.
- **Deploy job: `NEXT_PUBLIC_API_URL is not set`** → add it to `.env.production`
  on the VPS (step 3).
- **"Failed to fetch" in the browser** → `NEXT_PUBLIC_API_URL` / `CORS_ORIGIN` don't
  match your domain. Fix them and re-run the deploy.
- **502 Bad Gateway** → nginx can't reach the containers: check `$COMPOSE ps`
  shows api/web up with `127.0.0.1:4000->4000` / `127.0.0.1:3000->3000`, and that
  nothing else on the host uses ports 3000/4000 (`ss -ltnp | grep -E ':(3000|4000) '`).
- **413 Request Entity Too Large** on page uploads → add `client_max_body_size 12m;`
  to the nginx site (step 4) and `systemctl reload nginx`.
- **Deploy job: `failed to bind host port … :80` / `:443`** → an old deploy is
  trying to start Caddy; this stack no longer uses it — nginx on the host owns
  80/443. Make sure `main` is up to date and re-run.
- **Certificate errors** → DNS A record must resolve to the VPS before
  `certbot --nginx` can issue one; `certbot renew --dry-run` checks renewal.
