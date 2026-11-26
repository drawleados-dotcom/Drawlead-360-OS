# Deploying Drawlead OS to a Hostinger VPS (with GitHub CI/CD)

This runs the whole stack with Docker on a single VPS:

```
Internet ── Caddy (TLS) ──┬── /api/*  ──► api  (NestJS, :4000)
                          └── /*      ──► web  (Next.js, :3000)
                                          │
                                       Postgres (:5432, private)
```

> **Important:** this needs a **Hostinger VPS** (KVM plan), not Hostinger *shared*
> hosting. Shared hosting cannot run Node services, Docker, or Postgres.

Push to `main` → GitHub Actions builds, then SSHes into the VPS and redeploys.

---

## 0. One-time: push the code to GitHub

`gh` isn't installed here, so create the repo in the browser (github.com → New
repository, **private**, no README), then from this project folder:

```bash
cd /Users/vinothkumarbabu/Documents/APP_DRAWLEAD
git add -A
git commit -m "Drawlead OS: Phase 1 + deployment setup"
git branch -M main
git remote add origin git@github.com:<you>/drawlead-os.git   # or https URL
git push -u origin main
```

---

## 1. Provision the VPS

1. In hPanel, create a **VPS** (Ubuntu 22.04/24.04). Note its **IP**.
2. SSH in as root and install Docker + compose:

```bash
ssh root@YOUR_VPS_IP
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

3. (Recommended) open the firewall for web traffic:

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

## 2. Get the code onto the VPS

```bash
mkdir -p /opt/drawlead-os && cd /opt/drawlead-os
git clone https://github.com/<you>/drawlead-os.git .
```

## 3. Configure production env

```bash
cp .env.production.example .env.production
nano .env.production
```

Set at minimum:

- `DOMAIN` — your domain (e.g. `app.yourdomain.com`) for HTTPS, **or** `:80` to
  serve plain HTTP on the IP while testing.
- `POSTGRES_PASSWORD` — a strong password.
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` — run `openssl rand -base64 48` for each.
- `CORS_ORIGIN` and `NEXT_PUBLIC_API_URL` — match `DOMAIN`
  (e.g. `https://app.yourdomain.com` and `https://app.yourdomain.com/api`).
- Keep `SEED_DEMO=false` for production.

## 4. Point your domain at the VPS (for HTTPS)

Create a DNS **A record**: `app` → `YOUR_VPS_IP`. Caddy will obtain a Let's
Encrypt certificate automatically on first boot. (Skip this if using `DOMAIN=:80`.)

## 5. First deploy (manual)

```bash
cd /opt/drawlead-os
COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"
$COMPOSE build
$COMPOSE up -d db
# migrate schema, apply Row-Level Security, seed permissions/roles/450 industries
$COMPOSE run --rm api sh -lc "pnpm exec prisma migrate deploy && pnpm run db:rls && pnpm run prisma:seed"
$COMPOSE up -d
$COMPOSE ps
```

Visit `https://app.yourdomain.com` (or `http://YOUR_VPS_IP`). The API health check:
`https://app.yourdomain.com/api/health`.

Log in with the super-admin from `.env.production`
(`SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD`) or register a new workspace.

## 6. Enable automatic deploys (GitHub Actions)

On the VPS, create a deploy SSH key and authorize it:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/deploy -N ""
cat ~/.ssh/deploy.pub >> ~/.ssh/authorized_keys
cat ~/.ssh/deploy          # <- copy this PRIVATE key
```

In GitHub → repo **Settings → Secrets and variables → Actions**, add:

| Secret         | Value                                   |
| -------------- | --------------------------------------- |
| `VPS_HOST`     | your VPS IP                             |
| `VPS_USER`     | `root` (or your sudo user)              |
| `VPS_SSH_KEY`  | the **private** key printed above       |
| `VPS_APP_DIR`  | `/opt/drawlead-os`                      |
| `VPS_PORT`     | `22` (optional)                         |

Now every push to `main` runs `.github/workflows/deploy.yml`: it builds + type-checks,
then SSHes in, `git pull`s, rebuilds the images, runs migrations + RLS + seed, and
restarts the stack. Pull requests run `.github/workflows/ci.yml` (build only).

---

## Operations

```bash
COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"
$COMPOSE ps                 # status
$COMPOSE logs -f api        # API logs
$COMPOSE logs -f web        # Web logs
$COMPOSE logs -f caddy      # TLS / proxy logs
$COMPOSE restart api        # restart a service
$COMPOSE down               # stop everything (data persists in the volume)
```

**Database backup:**

```bash
$COMPOSE exec db pg_dump -U drawlead drawlead_os > backup_$(date +%F).sql
```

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

- **"Failed to fetch" in the browser** → the API or DB isn't up, or
  `NEXT_PUBLIC_API_URL` / `CORS_ORIGIN` don't match your domain. Check
  `$COMPOSE logs api` and `/api/health`.
- **Caddy cert errors** → DNS A record must resolve to the VPS before Caddy can
  issue a certificate; check `$COMPOSE logs caddy`.
- **`web` can't reach `api`** → they talk over the compose network as `api:4000`;
  the browser talks to the public `NEXT_PUBLIC_API_URL`. Both must be correct.
