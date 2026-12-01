# Finance & Insurance OS — Progress

Industry product for the 35 `finance-and-insurance.*` sub-categories, built on the
OS Configuration Manager engine that Consulting OS uses (`apps/api/src/consulting/os-*`).

## Decisions
- **Schema-driven operations.** The 6 finance operations are RECORDS operations (fields + statuses) on the existing records engine. There are no dedicated finance tables. Repayment schedules, reconciliation and settlement are fields and statuses, not calculations.
- **Compliance defaults are jurisdiction-neutral.** Each organisation records its own jurisdiction, regulator and checklist, and no regulator names ship in the defaults.
- **Maker-checker approvals** (Phase 5): the creator or submitter of a loan, claim, application or transaction cannot approve it.
- **No customer portal in v1.**
- **Sidebar:** the operations go in the **Operations department dropdown**, not in a separate section (standing rule for every industry OS).
- **Identifiers:** category slug `finance-and-insurance`. Product key `finance-insurance`, routes `/fi` and permissions `fi.*` are planned for Phase 4+ (`finance` is the Finance department).
- **Identity data:** applications store only the last 4 characters of an ID number.

## Phase status
| Phase | Status |
|---|---|
| 0 Inspection & plan | Done |
| 1 Category + 35 sub-categories | Done |
| 2 Eight default operations | Done |
| 3 Independent configurations (draft / publish / versions) | Done |
| 4 Dynamic sidebar | Next |
| 5 Functional pages (records UI under `/fi`, maker-checker, dashboard, reports, exports) | Pending |
| 6 Shared departments / Online / Settings | Pending |
| 7 Roles, permissions, audit, RLS check | Pending |
| 8 Testing & sample data / `/demoac` | Pending |

## Phases 1–3 (2026-12-01)
The 35 industries were already seeded (`prisma/data/industries.json`), so no category tables were needed. The configuration engine became multi-category.

**Created**
- `apps/api/src/finance-insurance/fi-products.ts`: category slug and the 35 workspace names.
- `apps/api/src/finance-insurance/fi-catalog.ts`: the 6 finance RECORDS operations. The 8-operation default is Dashboard + the 6 + Reports & Analytics; Dashboard and Reports reuse the common modules.
- `apps/api/src/consulting/os-categories.ts`: registry of configurable categories (name, workspace name, default operations), the full catalog and the merged "suggested" lookup.

**Modified**
- `consulting/os-bootstrap.ts`: uses the registry and the full catalog. The one-time "shorter default → v2" migration is limited to Consulting, so it never republishes finance configurations.
- `consulting/os-catalog.ts`: builders exported (`text`, `pick`, `st`, `schema`…) for reuse. No behaviour change.
- `consulting/os-config.service.ts`: `meta(category)` returns that category's roles. A draft is rejected if it contains another category's operation, or a role that doesn't apply to the category.
- `consulting/os-config.controller.ts`: `GET /admin/os-config/meta?category=`.
- `web/.../admin/os-config/page.tsx`: meta is loaded per selected category.
- `web/.../admin/os-config/editor.tsx`: library filter label "Consulting" → "Industry".
- `web/.../admin/os-config/preview-modal.tsx`: the sidebar heading follows the category.

**Database:** no schema change and no migration. The API start and the seed insert 6 operations and publish v1 for the 35 sub-categories.

**Tests:** `tsc --noEmit` passed for api and web. On embedded Postgres 17, migrate deploy, RLS and seed all ran: 127 operations and 49 configurations (14 consulting + 35 finance). A scripted run of `OsConfigService` passed all 24 checks:
- all 35 sub-categories published as v1 with the 8 operations in order
- re-running the bootstrap is idempotent
- draft → publish v2 → restore v1 → publish v3 on Asset Finance, while Banking Services and Vehicle Insurance stay unchanged
- a stale revision returns 409
- cross-category operations are refused both ways, and so is a role from another category
- the library shows finance + common operations only
- a custom finance operation can be created and added

## Remaining / known issues
- Finance businesses do not see a workspace yet. The product registration, the sidebar and the `/fi` pages are Phases 4–5.
- Some common operations in the finance library (Clients, Projects, Meetings, Calendar, Documents, Notifications) open Consulting pages. Phase 4/5 has to decide whether to reuse the Consulting runtime for finance or hide those operations from the finance library.
- No finance roles yet. The finance role list is the generic roles only, and finance roles come in Phase 7.
