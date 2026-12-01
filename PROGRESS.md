# Finance & Insurance OS — Progress

Industry product for the 35 `finance-and-insurance.*` sub-categories, built on the
OS Configuration Manager engine that Consulting OS uses (`apps/api/src/consulting/os-*`).

## Decisions
- **Schema-driven operations.** The 6 finance operations are RECORDS operations (fields + statuses) on the existing records engine. There are no dedicated finance tables. Repayment schedules, reconciliation and settlement are fields and statuses, not calculations.
- **Compliance defaults are jurisdiction-neutral.** Each organisation records its own jurisdiction, regulator and checklist, and no regulator names ship in the defaults.
- **Maker-checker approvals** (Phase 5): the creator or submitter of a loan, claim, application or transaction cannot approve it.
- **No customer portal in v1.**
- **Sidebar:** the operations go in the **Operations department dropdown**, not in a separate section (standing rule for every industry OS).
- **Identifiers:** category slug `finance-and-insurance`, product key `finance-insurance`. The workspace uses the shared configurable-OS runtime: routes `/consulting/*`, API `/api/consulting/*`, permissions `consult.*`. Nothing was copied.
- **Identity data:** applications store only the last 4 characters of an ID number.

## Phase status
| Phase | Status |
|---|---|
| 0 Inspection & plan | Done |
| 1 Category + 35 sub-categories | Done |
| 2 Eight default operations | Done |
| 3 Independent configurations (draft / publish / versions) | Done |
| 4 Workspace + dynamic sidebar (shared runtime) | Done |
| 5 Finance-specific work: maker-checker, finance dashboard KPIs, Excel/PDF exports | In progress (dashboard KPIs done) |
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

## Phase 4 (2026-12-01): workspace live for Finance businesses
The configurable-OS runtime that Consulting uses now serves both products, so Finance businesses get their published operations in the Operations dropdown, the "Finance & Insurance OS" heading with its Dashboard, and working record pages.

**Modified**
- API:
  - `common/products.ts`: `FINANCE_INSURANCE` product for the `finance-and-insurance` category, and `CONFIGURABLE_PRODUCTS`.
  - `common/decorators.ts` and `common/guards.ts`: `@RequireProduct(...products)` passes when the business has any one of them. Existing single-product uses are unchanged.
  - `consulting/consulting.controller.ts`: gated on `CONFIGURABLE_PRODUCTS`.
  - `consulting/consulting-access.ts`: workspace name and sub-category fallbacks come from the category registry.
  - `sample-data/index.ts` and `sample-data/consulting.ts`: Finance businesses get the schema-driven sample, with finance titles and values.
- Web:
  - `lib/products.ts`: product, rule, product info and name.
  - New `lib/fi-products.ts`: the 35 names, mirroring the API.
  - `lib/consulting.ts` and `consulting/layout.tsx`: enabled for either product.
  - `components/sidebar.tsx`: operations, the OS heading and the workspace badge.
  - `consulting/reports/page.tsx`: generic CSV filename.

**Tests:** tsc passed for api and web. On embedded Postgres the compiled API passed 21 end-to-end checks:
- an Asset Finance demo login fills sample data
- the workspace is "Asset Finance OS" with Dashboard + 7 operations in order, each with a page link
- every operation lists 3 sample records
- dashboard, reports, CSV export, lookups and settings all return 200
- creating an application returns 201, and an invalid value returns 400
- a Consulting operation returns 403 for the finance business
- the Consulting (Tendering) workspace still works

The UI was not rendered in a browser locally.

## Phase 5a (2026-12-01): finance dashboard KPIs + home redirect
- `/dashboard` now sends Consulting and Finance businesses to their published workspace dashboard (`/consulting`), like every other industry OS. Before this they landed on the generic business overview.
- The workspace dashboard gets a **Finance overview** section for `finance-and-insurance.*` businesses: approvals waiting (per operation), loan book outstanding, arrears, open claims and settled this month, active policies and renewals in 30 days, the application pipeline and approval rate, money in and out this month, unreconciled transactions, underwriting risk, and compliance issues. It also has an application pipeline chart by status (the bars open the list filtered to that status).
- Every figure is a count or sum of recorded field values. Blocks are omitted when the operation is hidden. Status keys the Super Admin removed count zero. Figures respect the user's record scope.

**Created:** `apps/api/src/finance-insurance/fi-dashboard.ts`, `apps/web/src/components/consulting/fi-dashboard.tsx`.
**Modified:** `consulting/consulting.service.ts` (`fi` in `GET /consulting/dashboard`), `web/(app)/consulting/page.tsx`, `web/(app)/consulting/m/[key]/page.tsx` (`?status=` preselects the tab), `web/(app)/dashboard/page.tsx`.
**Database:** none.
**Tests:** web tsc passed. API tsc passed on a clean checkout of HEAD plus these changes; the working tree's API tsc is blocked by unrelated in-progress edits in `rbac/catalog.ts`. A scripted run of `financeKpis` on the real finance schemas passed every figure, including the hidden-operation case. Not rendered in a browser.

## Remaining / known issues
- There is no Clients operation in the default 8. Applicants and policyholders are the shared Sales customers: they come from Sales › Customers and the record forms list them. The Super Admin can add the Clients operation from the library.
- Real Finance businesses created before this deploy keep their generic sample data (`SAMPLE_DATA_VERSION` was not bumped). Demo logins re-fill on every visit, so they get finance samples.
- Still to do in Phase 5: maker-checker on approval statuses, Excel and PDF exports. Finance roles come in Phase 7.
- No finance roles yet. The finance role list is the generic roles only, and finance roles come in Phase 7.
