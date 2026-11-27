# Health OS — security & privacy

Health OS stores highly sensitive personal health data. This document describes
what the platform does and what the operator must configure. It is written for
the engineers and the privacy officer who run Drawlead OS in production.

> Compliance-ready, not compliance-certified. The controls below are designed
> around India's **Digital Personal Data Protection Act 2023 (DPDP)**, NMC record
> retention rules and ABDM readiness. A formal assessment (and, for ABDM,
> certification) is still required before onboarding real hospitals.

## 1. Multi-tenant isolation

| Layer | Control |
| ----- | ------- |
| API | Every request resolves the active organisation (`X-Business-Id`) and the caller's memberships (`TenantGuard`). Every query is scoped by `businessId`; referenced ids are verified to belong to the same organisation. |
| Product gate | All `/health/*` routes carry `@RequireProduct('health')` — they refuse businesses that do not have Health OS, even for owners and super-admins. |
| Database | Postgres row-level security on all 17 Health OS tables (`prisma/rls.sql`). Production must connect as the non-owner `drawlead_app` role so the database enforces it too. |

## 2. Role-based access (minimum necessary)

| Role | Can | Cannot |
| ---- | --- | ------ |
| Organisation Admin / Owner | Everything, incl. any record (`health.emr.all`), privacy tools | — |
| Doctor | Own patients' EMR, notes (write/sign), prescriptions, lab orders, admissions | Billing settings, other doctors' notes (edit) |
| Nurse | Vitals, check-in, bed moves; EMR of admitted / today's patients | Write notes or prescriptions |
| Receptionist | Register patients, book/check-in, OPD billing | Any clinical record |
| Lab Technician | Lab worklist, results, reports | Full EMR |
| Pharmacist | Prescriptions, stock, dispensing, pharmacy billing | Full EMR |
| Accountant | Finance, reports | Clinical records |
| Patient | Own appointments, prescriptions, lab reports, bills (portal) | Anything else |
| Super Admin (platform) | Platform administration | — (product gate still applies) |

**Care relationship / break-the-glass.** A doctor can open a record only for
patients they have an appointment, consultation or admission with; nurses for
admitted patients or today's appointments. Anyone else with EMR permission must
give a reason — access is allowed but logged as `emr.break_glass` and listed in
**Health OS → Settings → Medical-record access audit** for review.

Signed consultation notes are locked; corrections go in a new note.

## 3. Audit trail

Every clinical read and write is written to `audit_logs` with actor, time, IP,
user agent and patient: `emr.viewed`, `emr.break_glass`, `emr.encounter_*`,
`emr.prescription_*`, `lab.*`, `pharmacy.dispensed`, `ipd.*`, `consent.*`,
`patient.*`. Per-patient access history is on the patient's **Access log** tab.
Audit rows must not be deleted; ship them to write-once storage in production.

## 4. Encryption

**In transit:** TLS via nginx on the host (DEPLOY.md step 4); the API and web
containers are bound to 127.0.0.1 and never exposed directly.
Use `sslmode=require` on the database URL when Postgres is not on the same host.

**At rest (field level):** consultation notes (complaint, history, examination,
diagnosis, plan), admission reasons and discharge summaries are encrypted by the
API with **AES-256-GCM** before they reach the database (`src/common/crypto.ts`).
The database, its backups and anyone with SQL access see only `enc:v1:…`.

```bash
# Generate once per environment and store in your secret manager
openssl rand -base64 32      # → HEALTH_DATA_KEY
```

* Production refuses to store clinical data without `HEALTH_DATA_KEY`.
* Development uses a built-in development key (warning logged) — never real data.
* **Losing the key makes encrypted notes unreadable.** Back it up separately from
  database backups. Rotation: add an `enc:v2` prefix with the new key and keep v1
  decryptable, then re-encrypt in a background job.

**At rest (volume):** additionally enable disk/volume encryption on the database
host (e.g. LUKS or the provider's encrypted volumes).

## 5. Backup & recovery

`scripts/backup-db.sh` takes a compressed `pg_dump`, optionally encrypts it with
`age`/GPG, and prunes old copies. Recommended:

* Nightly logical backup + continuous WAL archiving (point-in-time recovery).
* Keep 30 daily / 12 monthly copies, in a different region/account.
* Restore drill every quarter: `pg_restore` into a scratch database, run the
  app against it, verify a sample of encrypted notes decrypts with the key.
* Recovery targets: RPO ≤ 15 min (with WAL), RTO ≤ 4 h.

## 6. Consent & privacy (DPDP)

* Consent for treatment, data processing, sharing and communication is captured
  at registration and can be granted/withdrawn later; history is kept.
* Patients see their own data in the portal; staff can export on request.
* **Retention:** configurable per organisation (default 3 years — NMC minimum
  after the last visit). **Erasure** ("Anonymise patient") is blocked until the
  retention period has passed; it then strips identifiers and narrative notes
  while keeping de-identified rows for statistics. Every anonymisation is audited.

## 7. Sessions & authentication

Short-lived JWT access tokens (15 min) with rotating refresh tokens (revoked on
use and on logout); bcrypt password hashes. Recommended next steps before going
live: MFA for clinical roles, idle-session timeout on shared workstations, and
rate limiting on `/auth/*`.

## 8. Operator checklist

- [ ] `HEALTH_DATA_KEY` set from a secret manager (and backed up separately)
- [ ] `DATABASE_URL` uses the `drawlead_app` role (RLS enforced)
- [ ] TLS everywhere; database not publicly reachable
- [ ] Nightly encrypted backups + WAL archiving; restore drill scheduled
- [ ] Audit logs shipped to write-once storage
- [ ] Break-the-glass report reviewed weekly by the privacy officer
- [ ] SMS/WhatsApp provider DPA signed before enabling patient messaging
