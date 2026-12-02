# Training & Coaching OS

All 12 `training-and-coaching.*` industries use `/training` and `/api/training`.
Operations appear in the shared Operations menu, with independent business settings for order, labels, visibility, shortcuts and assessment/certificate options.

Implemented workflows: enquiries and follow-ups, demo/counselling bookings, admissions, learners and corporate clients, courses and batches, trainer scheduling and attendance, learning materials and progress, assessments and certificates, fee invoices, instalments, payments, refunds, expenses and reports.

Sales leads, customers, Finance invoices/payments and expenses are reused. Migration `9g_training_os` adds 15 Training tables and related enums; `prisma/rls.sql` provides tenant policies. Academy manager, trainer and counsellor roles are registered alongside the shared accountant role. Trainers see their assigned sessions and learners.

Demo data is provisioned when `SEED_DEMO=true`: BrightPath has 12 businesses, 300 enquiries, 240 learners/admissions, 60 courses and 300 sessions. Re-running the seed preserves existing Training records. `/demoac` opens the selected subcategory. Demo logins use the existing demo password: `training@drawlead.os`, `manager.training@drawlead.os`, `counsellor.training@drawlead.os`, `accounts.training@drawlead.os`; `trainer.training@drawlead.os` belongs to Language Teaching.

## Verification

Run API and web `pnpm exec tsc --noEmit`, plus the web production build. Against a **disposable local UTF-8 PostgreSQL database**, apply migrations and RLS, seed with `SEED_DEMO=true`, and start the API on port 4019. Then run from `apps/api`:

```powershell
$env:DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:PORT/training_test'
$env:TRAINING_TEST_API='http://127.0.0.1:4019/api'
pnpm test:training
```

The integration script refuses remote databases/APIs. It adds verification records and checks all subcategories, admission billing, overpayment rejection, refunds, tenant boundaries, booking conflicts, learning progress, results, certificate issuance/revocation, trainer permissions, independent settings and seed idempotency. Use the test database only.

Demo bookings share the calendar's clash checks and transaction lock. Certificate eligibility is rechecked within its issuance lock so simultaneous requests cannot issue duplicate active certificates.

## Deployment

Use the existing main-branch GitHub Actions deployment. It applies the additive migration, RLS and seed through the standard release process. No separate service or production reset is required.
