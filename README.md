# Drawlead OS

**One OS. Every Business.** — a multi-industry Business Operating System.

This repository is the **Phase 1 foundation**: authentication, the account →
business → branch tenancy model, role-based access control, multi-tenant
isolation (Postgres Row-Level Security), audit logging, the **450-industry
directory** with a searchable picker, and an industry-aware 360° dashboard shell
with all six departments.

```
APP_DRAWLEAD/
├── apps/
│   ├── api/        NestJS + Prisma (REST API)
│   └── web/        Next.js (App Router) customer application
├── scripts/
│   └── generate-industries.mjs   industry directory generator (single source)
├── docker-compose.yml            Postgres + Redis
└── pnpm-workspace.yaml
```

Stack: **Next.js / React / TypeScript / Tailwind** (web) · **NestJS / Node /
REST** (api) · **PostgreSQL / Prisma** · Redis (reserved for later phases).

---

## Prerequisites

- **Node 20+** and **pnpm** (`npm i -g pnpm`)
- **PostgreSQL 14+** — either:
  - Docker: `docker compose up -d` (starts Postgres on `5432` + Redis), or
  - a local Postgres with a `drawlead_os` database.

## Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Configure the API env (used by Prisma CLI and the API)
cp .env.example apps/api/.env
#   -> edit DATABASE_URL / DIRECT_DATABASE_URL and the JWT secrets

# 3. Start Postgres (if using Docker)
docker compose up -d

# 4. Generate the Prisma client
pnpm db:generate

# 5. Create the schema, apply Row-Level Security, and seed
pnpm db:setup     # == db:migrate + db:rls + db:seed

# 6. Run both apps (api on :4000, web on :3000)
pnpm dev
```

Open **http://localhost:3000**. API docs (Swagger) are at
**http://localhost:4000/api/docs**.

### Seeded logins

| Account        | Email               | Password     |
| -------------- | ------------------- | ------------ |
| Demo business  | `demo@drawlead.os`  | `Demo123!`   |
| Platform admin | `admin@drawlead.os` | `ChangeMe123!` |

Or register a fresh workspace at `/register` — pick your industry from the
searchable 450-industry picker and your dashboard is configured for it.

---

## How tenancy & isolation work

Every request authenticates with a JWT (`Authorization: Bearer …`) and selects an
active business with the **`X-Business-Id`** header. `TenantGuard` resolves the
caller's memberships for that business and attaches the effective permission set;
`@RequirePermissions(...)` enforces it per route.

Isolation is enforced at two layers:

1. **Application layer** — every query is scoped by `accountId` / `businessId`
   and validated against memberships.
2. **Database layer** — Postgres **Row-Level Security** (`apps/api/prisma/rls.sql`).
   RLS restricts the non-owner role `drawlead_app`. In development Prisma connects
   as the table owner (RLS is transparent, the app just runs); in production point
   `DATABASE_URL` at `drawlead_app` and isolation is enforced by the database.
   See [docs/security.md](docs/security.md).

## The industry directory

`scripts/generate-industries.mjs` is the single source of truth (450 industries
across 28 categories). Running it emits:

- `apps/web/src/lib/industries.ts` — bundled into the web app so the registration
  picker is instant and works before login.
- `apps/api/prisma/data/industries.json` — seeded into the `industries` table.

To change the directory, edit the generator and re-run `node
scripts/generate-industries.mjs`, then `pnpm db:seed`.

---

## Scripts (run from the repo root)

| Script             | What it does                                     |
| ------------------ | ------------------------------------------------ |
| `pnpm dev`         | Run api + web in watch mode                      |
| `pnpm build`       | Build both apps                                  |
| `pnpm db:generate` | Generate the Prisma client                       |
| `pnpm db:migrate`  | Create/apply migrations (`prisma migrate dev`)   |
| `pnpm db:rls`      | Create the app role + apply RLS policies         |
| `pnpm db:seed`     | Seed permissions, roles, industries, demo tenant |
| `pnpm db:setup`    | migrate + rls + seed                             |

## API surface (Phase 1)

```
POST   /api/auth/register         create account + first business
POST   /api/auth/login            email + password -> tokens
POST   /api/auth/refresh          rotate tokens
POST   /api/auth/logout           revoke a refresh token
GET    /api/me                    profile + accessible accounts/businesses
GET    /api/me/context            effective permissions for X-Business-Id
GET    /api/accounts              list / POST create / GET :id
GET    /api/businesses            switcher list / POST create
GET    /api/businesses/current    active business + counts  (PATCH to update)
GET    /api/branches              list / POST / GET :id / PATCH :id
GET    /api/memberships           list / POST invite / DELETE :id revoke
GET    /api/rbac/permissions      permission catalog
GET    /api/rbac/roles            roles for the active business
GET    /api/audit                 audit log for the active business
GET    /api/health                liveness + db check
```

## Roadmap

- **Phase 1 (this repo)** — foundation, auth, tenancy, RBAC, RLS, industry directory. ✅
- **Phase 2** — the six departments' core modules + cross-department flow.
- **Phase 3** — Industry Intelligence Engine, templates, full Construction /
  Healthcare / Ecommerce blueprints.
- **Phase 4** — Integration Hub (WhatsApp, Meta, Google, Shopify…) + automation.
- **Phase 5** — AI layer, Super Admin / Industry Builder, subscriptions, launch.
```
