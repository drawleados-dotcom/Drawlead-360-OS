# Real Estate OS

Third industry product on the Drawlead OS platform, built the same way as Health OS:
one multi-tenant app; the product switches on from the industry chosen at registration.

## Activation
`real-estate-services.*` keys listed in `REAL_ESTATE_KEYS` (`apps/api/src/common/products.ts`,
mirrored in `apps/web/src/lib/products.ts`): agency / broker (new entry), residential agent,
buying agent, commercial real estate, property management (residential + commercial),
apartment administrator, rentals, investments and **real estate development** (moved here
from Construction OS). Cleaning, staging, inspection, appraisal etc. stay generic.

## Where things live
| Need | Module |
|---|---|
| Leads / enquiries, CRM, follow-ups | Sales department (generic). Real Estate adds new-enquiry alerts |
| Invoices, receipts, payments, expenses | Finance department (generic). Deal instalments raise Finance invoices |
| Employees, attendance | HR department (generic). Agents can link to an HR record |
| Properties, site visits, sales & rentals, clients, agents & commissions, documents, reports, settings | **Operations → Real Estate OS** (`/real-estate/*`, API `apps/api/src/real-estate`) |
| Buyer / tenant self-service | Client portal (`/portal`, API `GET /portal/real-estate`) |

## Roles
Owner/Admin (organisation admin), **Real Estate Manager**, **Property Manager**, **Sales Agent**,
Accountant, Employee, **Client** (shared with Construction OS). Sales Agents see only their own
visits, deals, commissions and clients (`realestate.data.all` lifts that).

## Deals
- Sale: `BOOKED → AGREEMENT → COMPLETED` (registered → property SOLD).
- Rental: `BOOKED → ACTIVE` (property RENTED) `→ COMPLETED` (lease ended → property AVAILABLE).
- Cancelling voids unpaid invoices, drops future lines and re-lists the property.
- Commission = rate % of deal value (sale price, or total rent over the lease); approved when the
  sale registers / lease starts; paying it records a Finance expense.

## Background jobs (every 5 min, `EstateScheduler`)
Visit reminders (agent + client), auto-invoicing of instalments N days before due, payment-due and
overdue alerts, lease and document expiry alerts. All idempotent via notification dedupe keys.

## Files
Local disk driver (`FILE_STORAGE_DIR`, default `apps/api/storage`; `dl_files` volume in
`docker-compose.prod.yml`). Uploads are checked by MIME type **and** magic bytes (JPG/PNG/WEBP/PDF/
Word/Excel, 15 MB). Downloads only via the API: authenticated route, or 1-hour HMAC-signed links
(`FILE_SIGNING_KEY`, falls back to `JWT_ACCESS_SECRET`). **Back up the files volume alongside the
database** — `scripts/backup-db.sh` covers only Postgres. Swap in S3/R2 by implementing
`FileStorage` in `apps/api/src/real-estate/storage.ts`.

## Data
Migration `7_real_estate_os`; RLS policies for the new tables appended to `prisma/rls.sql`.
Demo tenant "Skyline Realty" (`prisma/seed-real-estate.ts`), password `Demo123!`:
`realestate@` owner, `remanager@`, `propmanager@`, `agent@`, `agent2@`, `accounts.realty@`,
`frontdesk.realty@`, clients `buyer@` and `tenant@` — all `@drawlead.os`.
