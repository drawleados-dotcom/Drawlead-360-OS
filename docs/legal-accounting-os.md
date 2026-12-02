# Legal & Accounting OS

The industry product for the 33 `legal-and-accounting.*` sub-categories (Accounting Services … Wills/Trusts, Other).
It is the third category on the OS Configuration Manager engine, after Consulting OS and Finance & Insurance OS.
Nothing was copied: it uses the shared configurable-OS runtime (`apps/api/src/consulting/`, web `/consulting/*`).

| | |
|---|---|
| Category slug | `legal-and-accounting` (industries already in `prisma/data/industries.json`) |
| Product key | `legal-accounting` (`CONFIGURABLE_PRODUCTS`) |
| Routes / API / permissions | `/consulting/*`, `/api/consulting/*`, `consult.*` |
| Catalog | `apps/api/src/legal-accounting/la-catalog.ts`, names in `la-products.ts` (web mirror `apps/web/src/lib/la-products.ts`) |

## The eight starting operations

Every sub-category starts with the same eight, published as version 1 by `os-bootstrap.ts`. After that the Super Admin edits each sub-category independently in `/admin/os-config`.

| # | Sidebar name | Operation | Kind |
|---|---|---|---|
| 1 | Dashboard | `dashboard` | common |
| 2 | Clients & Engagements | `la-engagements` | records (client required) |
| 3 | Cases, Matters & Service Management | `la-matters-law` / `la-matters-accounting` / `la-matters-corporate` | records |
| 4 | Accounting & Financial Management | `la-accounting` | records |
| 5 | Documents, Contracts & Records | `documents` (renamed in the starting configuration) | common |
| 6 | Tasks, Appointments & Deadlines | `la-deadlines` | records |
| 7 | Compliance & Risk Management | `la-compliance` | records |
| 8 | Reports & Analytics | `reports` | common |

Operation 3 has three field sets that share one sidebar name, picked by practice group:
- **Law practice (21):** courts, hearings, parties, limitation dates. Covers every "… Law" sub-category, Lawyer, Mediator, Legal Service Plan and Law Enforcement Officer.
- **Accounting, tax & payroll (6):** Accounting Services, Auditor, Bookkeeping, CPA, Payroll Service, Tax Advisor.
- **Corporate & notarial (6):** Company Formation, Offshore Company Set up, Notary, Conveyancing, Government Services, Other.

The operations go in the **Operations department dropdown**, under the "Legal & Accounting OS" heading with its Dashboard (listed once).

## Decisions
- **Records, not dedicated tables.** Clients are the platform's Customers; engagements, cases, entries, deadlines and compliance items are records on the shared engine. Accounting is a register (entries, approval, payment and reconciliation status), **not** a double-entry ledger: there are no balanced journals, trial balance or generated financial statements.
- **Jurisdiction-neutral compliance.** Each firm records its own jurisdiction and regulator; no regulator rules ship in the defaults.
- **Nothing is automatic.** No filing is submitted, no money moves, nothing is approved by the system.

## Shared engine features added (also available to Consulting and Finance)
- **Two-person approval (maker-checker).** A status can be marked "Needs approval" (OS Configuration Manager → operation → statuses). Only someone with `consult.record.approve` who did **not** create the record can move it there; a record cannot be created in such a status; while in it, its details are locked except for an approver. Approvals are audit-logged (`consulting.record.approved`) and the creator is notified. Legal defaults: Approved to act, Approved for filing, Approved for submission, Approved (accounting), Signed off (compliance).
- **Repeating items.** A record with a `recurrence` field ("Repeats") that reaches a green finished status gets its next occurrence created once, one period later (month-end safe).
- **Reminders.** A record with a `reminder` field notifies its owner that many days before its date; documents with an expiry date notify the uploader 30 days before and on the day. Background sweep every 30 minutes (`consulting-reminders.service.ts`, off with `DISABLE_SCHEDULER=true`), de-duplicated. Records without a `reminder` value get nothing, so existing operations behave as before.
- **Document expiry** (`cs_documents.expiresOn`, migration `9k_document_expiry`): set on upload or edit, shown as a badge, filterable (expired / within 30 days), counted on the dashboard.
- **Exports.** Every records register: CSV and Excel with the list's filters (`GET /consulting/ops/:key/records/export?format=csv|xlsx`, needs `consult.report.export`, audit-logged). Reports: CSV and Excel. Print / PDF via the browser (the app's sidebar and top bar are hidden when printing). The Excel writer (`apps/api/src/common/xlsx.ts`) has no dependencies.
- **Dashboard:** client count for workspaces whose records link to clients, alerts (open records in a red status or with an alert raised), document expiry, expenses this month, and an "Open items by operation" chart.
- **Clients without a Clients operation.** The client API and profile page open when any operation links records to clients; record forms have a **New** client button.

## Roles (Legal & Accounting only)
| Role | Slug | Highlights |
|---|---|---|
| Managing Partner | `managing-partner` | everything in the workspace, approves, team, audit log |
| Lawyer / Accountant | `fee-earner` | own clients and records, approves colleagues' work, exports |
| Paralegal / Assistant | `paralegal` | prepares work; cannot approve or delete |
| Compliance Officer | `compliance-officer` | sees every record, signs off compliance, audit log, exports |

Records are visible to their owner and creator unless the role sees all records (`consult.data.all`). Restricted documents open only for the chosen roles.

## Tests run (2026-12-01, embedded Postgres 17, API from source, production web build)
- Migrations including `9k_document_expiry`, RLS and seed: all applied.
- Database checks (16): 33 configurations published as v1, eight operations in order with the right names, field-set split 21/6/6, approval statuses, four role templates with the intended permissions.
- End-to-end (51): every one of the 33 demo workspaces opens with the eight operations, three valid sample records per operation, CSV and Excel exports, dashboard, documents, reports and clients; maker-checker with real second and third users (self-approval refused, paralegal refused, assigned fee earner approves, audit log and notification written, approved entry locked); monthly repeat (31 Jan → 28 Feb); a new client from the engagement form; Finance operations refused in a Legal workspace; another firm cannot open a record; Super Admin draft (rename, re-icon, remove, reorder), publish, stale revision 409, cross-category operation and role refused, restore v1, Family Law unaffected; Consulting (Tendering) and Finance (Asset Finance) still work.
- Reminder sweep (5): "Tomorrow:" reminder to the owner, document-expiry notices, no notice for expired documents, a second sweep sends nothing, no reminders for Consulting records.
- Row-level security as a non-owner role (5): only the current firm's records and documents are visible; nothing without a business set; updates and inserts into another firm are refused.
- Screenshots at 1440 px and 390 px: no console errors, no horizontal overflow.

## Known gaps
- No double-entry ledger, trial balance or generated financial statements (by decision).
- The Calendar operation is not one of the eight; deadlines show on it once the Super Admin adds it.
- API rate limiting does not exist anywhere in the platform; it should be added platform-wide, separately.
- Existing Legal businesses created before this release keep their earlier generic sample data (`SAMPLE_DATA_VERSION` not bumped, same as Finance). Demo logins fill Legal samples.
- Finance operations already in production keep their statuses without "Needs approval"; the Super Admin can tick it per status.
