# Consulting OS

The industry product for all 14 Consulting sub-categories: Business Advisor,
Business Broker, Business Consultant (general, management, organization &
process, quality management, small business, turnaround), Diversity, Equity &
Inclusion, Energy Consulting, Privacy Expert / DPO, Professional Organizer,
Tendering and Other. Product key `consulting` (the whole `consulting` category),
web routes `/consulting`, API `/api/consulting`, permissions `consult.*`
(department `CONSULTING`), migration `9j_consulting_os`.

Each sub-category has its own workspace name (Business Broker OS, Tendering OS…),
but the operations it shows are not hard-coded. They come from a configuration
the Super Admin publishes in the **OS Configuration Manager**
(`/admin/os-config`), so a new operation or a changed field needs no code.

## How a workspace is assembled

```
Operation library (os_operation_modules)        Super Admin: add / edit / archive operations
        │  pick, order, rename, set roles
        ▼
Draft configuration per sub-category (os_configurations + items)
        │  publish
        ▼
Published version (os_configuration_versions.items: frozen snapshot)
        │  read on every request
        ▼
Workspace: sidebar + API gate (ConsultingAccess)
```

- **Operation kinds**: fixed pages (`DASHBOARD`, `CLIENTS`, `PROJECTS`,
  `MEETINGS`, `CALENDAR`, `DOCUMENTS`, `REPORTS`, `NOTIFICATIONS`), `LINK` to a
  shared department page (leads, invoices, expenses, employees) and `RECORDS`:
  a schema-driven register (statuses, fields, record prefix, client link, date)
  stored in `cs_records.data`. The API validates every value against the
  published schema (`src/consulting/os-schema.ts`).
- **Snapshots**: a published version freezes names, icons, roles and each
  operation's field schema. Library edits reach a workspace only when the
  sub-category is published again. Versions can be compared and restored.
- **Starting point**: `src/consulting/os-catalog.ts` holds the built-in library
  (around 120 operations) and each sub-category's default set.
  `bootstrapOsConfig` (run by `prisma/seed.ts` and at API start) adds missing
  operations and publishes version 1 for any sub-category without a
  configuration. It never overwrites the Super Admin's edits.
- **Access**: an operation that isn't published, is hidden by the organisation
  (`/consulting/settings`) or isn't open to the user's role answers 403 even
  when its URL is called directly. Owners and admins see every published
  operation.
- **Shared tables**: clients are generic `Customer` rows (consulting status,
  industry and website in `preferences.consulting`). Projects and tasks are the
  Operations tables. Leads, invoices, expenses and employees are the shared
  department modules.

## Roles

| Role | Slug | Scope |
|---|---|---|
| Practice Manager | `practice-manager` | Every client, record, project, meeting and document; reports and workspace settings |
| Consultant | `consultant` | Their own records, meetings, projects and documents; adds clients |
| Associate | `consulting-associate` | Records and tasks assigned to them; meetings and shared documents |

`consult.data.all` decides whether someone sees everything or only what they
own or created.

## Tables

`os_operation_modules`, `os_configurations`, `os_configuration_items` and
`os_configuration_versions` are platform tables with no tenant column and no
RLS. `cs_records`, `cs_record_events`, `cs_meetings`, `cs_documents` and
`cs_document_versions` are tenant tables with `tenant_isolation` policies in
`prisma/rls.sql`.

Meetings cannot double-book a consultant. Documents keep every version in
storage, and access is `ALL_STAFF`, `RESTRICTED` (listed roles) or `PRIVATE`.

## Sample data

`src/sample-data/consulting.ts` (from `fillBusinessSample`,
`SAMPLE_DATA_VERSION` 9) fills a workspace nobody has started:

- 8 company clients, or 6 households for Professional Organizer
- 3 projects with tasks
- 3 records for every published `RECORDS` operation, in different statuses
  with one overdue (Contacts gets one per client)
- 13 meetings from three weeks ago to two weeks ahead
- 5 documents with stored text files, one with two versions

Records are generated from the published schema and pass the API's own
validation, so a configuration the Super Admin changed still gets valid
samples.

## Testing

Tested 2026-12-01 on embedded Postgres 17:

- `prisma migrate deploy`: no drift against `schema.prisma`.
- `apply-rls.ts` and the seed ran cleanly. The seed published 14
  configurations from 121 operations.
- The API was started, and each of the 14 sub-categories was put through a
  demo login (`POST /auth/demo`) and sample fill.
- For each one, every records list was called, plus the dashboard, clients,
  meetings, documents, projects, tasks, lookups, settings, calendar, reports
  and CSV export. All returned 200.
- The first record of each operation was re-saved through `PATCH` and passed
  validation (an invalid value returns 400).
- Document downloads worked for both the latest version and version 1.

The API connected as the database superuser, so RLS was not exercised by the
`drawlead_app` role in this run.
