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

> **Important:** this needs a **Hostinger VPS** (KVM plan, 2 GB+ RAM; 4 GB is
> comfortable since images are built on the server), not Hostinger *shared*
> hosting. Shared hosting cannot run Node services, Docker, or Postgres.

**How CI/CD works**

| Event                 | Workflow                        | What happens                                                                 |
| --------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| Pull request → `main` | `.github/workflows/ci.yml`      | Install, Prisma generate, build API + web (type-check). No deploy.           |
| Push / merge → `main` | `.github/workflows/deploy.yml`  | Same build; if green, SSH into the VPS, check out **that exact commit**, rebuild images, migrate + RLS + seed, restart, and verify `/api/health`. |
| Manual                | Actions → Deploy → Run workflow | Redeploy the current `main`.                                                 |

The VPS never needs GitHub credentials: the workflow fetches the private repo with
the job's short-lived `GITHUB_TOKEN`. Deploys are queued (never two at once), and a
deploy fails red if the API isn't healthy afterwards.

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

No `git clone` needed — the first deploy fetches the code into it.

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

This file stays on the server only — it is git-ignored and never baked into images.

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

## 6. First deploy

GitHub → **Actions → Deploy → Run workflow** (or just push to `main`). The first run
takes longest (it builds both images from scratch). When it's green, visit
`https://app.yourdomain.com` (or `http://YOUR_VPS_IP`). API health: `/api/health`.

From then on: **every push to `main` deploys automatically.** Work on a branch and
open a PR to get the CI check before it goes live.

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

**Manual deploy** (same steps the workflow runs, from whatever is checked out):

```bash
$COMPOSE build
$COMPOSE up -d db
$COMPOSE run --rm api sh -lc "pnpm exec prisma migrate deploy && pnpm run db:rls && pnpm run prisma:seed"
$COMPOSE up -d
```

**Roll back:** GitHub → Actions → pick the last good **Deploy** run → *Re-run all
jobs* redeploys that commit. (Database migrations are not rolled back.)

**Database backup:**

```bash
$COMPOSE exec -T db pg_dump -U drawlead drawlead_os > backup_$(date +%F).sql
```

**Env changes:** edit `.env.production` on the VPS, then re-run the Deploy workflow
(`NEXT_PUBLIC_API_URL` is baked into the web build, so it needs a rebuild).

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

- **Deploy job: `.env.production is missing`** → do step 3, then re-run the workflow.
- **Deploy job: `missing server host` / "Missing repository secret(s)"** → the
  secrets from step 5 aren't set as **repository secrets**. Check they're on the
  *Secrets* tab (not *Variables*), not only under an Environment, and named exactly
  `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`.
- **Deploy job: `ssh: handshake failed` / `unable to authenticate`** → `VPS_SSH_KEY`
  must be the full *private* key (including the `-----BEGIN/END-----` lines) and its
  `.pub` must be in `~/.ssh/authorized_keys` for `VPS_USER`.
- **Deploy job: `API did not become healthy`** → the job prints the last 100 API log
  lines; usually a bad `.env.production` value, or `POSTGRES_PASSWORD` was changed
  after the database volume was first created.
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
- **Build killed / exit 137 on the VPS** → out of memory while building; add swap
  (`fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`)
  or move to a larger plan.
