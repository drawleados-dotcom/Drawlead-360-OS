# Computer & Programming OS

The tenth industry product: **12 branded OS products on one shared module set**,
one for each sub-industry of the *Computer & Programming* category. Product key
`tech`, web routes `/tech`, API `/api/tech`, permissions `tech.*` (department
`TECH`), migration `9g_tech_os` (extended phase by phase).

| Product | Industry key | For |
| --- | --- | --- |
| App Developer OS | `computer-and-programming.app-developer` | Mobile / web / SaaS developers, agencies, freelancers |
| Cloud Services OS | `…cloud-services` | Cloud & hosting providers, infrastructure, server management |
| Computer Retailer OS | `…computer-retailer` | Computer, laptop & hardware shops, wholesalers |
| Computer Software OS | `…computer-software` | Software product companies, vendors, licensing |
| Computer Training OS | `…computer-training` | Computer institutes, programming academies, IT training |
| Data Security OS | `…data-security` | Cybersecurity, data protection, security services |
| ERP Software OS | `…erp-software` | ERP vendors, implementation & consulting |
| IT & Networks OS | `…it-and-networks` | IT support, network installation, infrastructure maintenance |
| IT Consultants OS | `…it-consultants` | Technology consulting & advisory, independent consultants |
| Portal & Content Provider OS | `…portal-and-content-provider` | Web portals, digital publishing, content providers |
| Programmer OS | `…programmer` | Freelance programmers, independent developers |
| Computer & Programming OS | `…other` | Any other business in the category |

The products differ **only** in identity (name, description, icon, colour) and a
few starter defaults (task categories). There are no product-specific modules and
no per-product code paths.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Product registry & identity, activation on sign-up, 9 roles + permissions, workspace home, Settings, logo upload, collapsible / mobile sidebar | **Done** |
| 2 | Dashboard, CRM, Leads (pipeline, follow-ups, convert / reject, analytics), Projects, Tasks, notes & documents on every record, deadline alerts | **Done** |
| 3 | Employees, Departments & Teams, Attendance, Leave, Timesheets | Next |
| 4 | Billing (invoices, payments, advances, refunds, PDF), Expenses (approvals, recurring), Customer subscriptions | |
| 5 | Reports & analytics (charts, CSV / Excel / PDF export), Notifications, Audit views | |
| 6 | Demo org on /demoac, sample data for all 12 products, tenant-isolation & RBAC test suite, deploy | |

## Creative Studio OS (same module set)

Ten Advertising & Marketing sub-industries also run this module set under the
name **Creative Studio OS**: Graphic Designer, Photographer, Photographer –
Commercial, Videographer / Film Producer, Podcasts, Publisher, Web Design, Web
Development, Web Shop Services and Other. `techProductFor()` returns
`CREATIVE_PRODUCT` (`creative: true`) for those keys, and `creativeKind()`
(design, photo, video, audio, publishing, web) picks the starter task and
customer categories and packages.

Creative businesses get three extras (migration `9i_creative_studio_os`):

- **Packages** (`tech_packages`, `/tech/packages`): services with price, unit,
  deliverables, revision rounds and turnaround. Each kind of studio gets a
  starter list.
- **Quotes** (`tech_quotes`, `/tech/quotes`): lines from packages or custom,
  discount and tax. Changing a sent quote returns it to draft. Accepting
  records who accepted and starts a project: budget = quote total, scope
  copied, revision rounds = the highest in its packages.
- **Proofs** (`tech_proofs`, project tab *Proofs*): versions with a file and/or
  preview link. Staff record approval or changes. Rounds used are counted
  against rounds included.

Permissions reuse `tech.*`: quotes need `tech.lead.read / update`, packages
`tech.settings.manage`, proofs `tech.project.update` or `tech.task.update`. The
sidebar shows Packages and Quotes only for Creative Studio businesses.

## Architecture

The platform is a modular monolith: **NestJS API + Next.js web + PostgreSQL via
Prisma**, the same stack as the other nine products. (The spec named Express,
React Router, TanStack Query and Socket.IO; we stay on the platform stack so all
products share auth, RBAC, tenancy, audit and deployment. Notifications are in-app
with polling, no WebSocket server.)

```
Central platform                        Computer & Programming OS (product "tech")
─────────────────                       ──────────────────────────────────────────
Users, Accounts (orgs), Businesses      src/tech/tech-products.ts   registry of the 12 products
Industry directory (industryKey)   ──►  common/products.ts          category computer-and-programming → "tech"
Memberships, Roles, Permissions         rbac/catalog.ts             tech.* permissions, 5 product roles
TenantGuard / PermissionsGuard     ──►  @RequireProduct('tech') + @RequirePermissions('tech.…') on every route
AuditLog, Notification, file storage    reused as-is
Customer, Lead, Project, Task,          reused; tech_* tables add only what they lack
Employee, Attendance, TimeEntry,
Invoice, Payment, Expense
```

**Registration flow.** Sign-up → pick *Computer & Programming* → pick one of the
12 → the business is created with `industryKey = computer-and-programming.<slug>`
→ `productsForIndustry()` activates `tech` → role templates that apply to the
product are cloned into the business → the owner lands on `/tech` showing their
product's name. Admins invite staff from Settings → Users.

**One codebase.** `techProductFor(industryKey)` returns the identity; everything
else (pages, API, data) is shared. Adding a 13th product = one registry entry.

## Tenant isolation

- Every tenant-owned row carries `businessId` (and the business its `accountId`).
- The frontend's `X-Business-Id` is **never trusted**: `TenantGuard` resolves the
  caller's memberships for that business and refuses (403) otherwise; it also sets
  the active products and the effective permission set.
- Every service query filters by `tenant.businessId`; related ids supplied by the
  client (customer, project, employee…) are checked to belong to the same business
  before use.
- Postgres RLS (`prisma/rls.sql`) is the second layer: with the non-owner
  `drawlead_app` role every statement is filtered by `app.current_business_id`.
- Files are stored per business (`<businessId>/<yyyy-mm>/<uuid>.<ext>`) and only
  served through short-lived HMAC-signed links (`/api/tech/files/:id/raw`), with
  type checked by declared MIME **and** magic bytes.
- Data scope inside an organisation: `tech.data.all` (everything),
  `tech.data.department` (records of the user's departments / teams plus their
  own), otherwise only records assigned to or created by the user. Branch-scoped
  memberships further limit to that branch.

## Roles & permissions

Nine standard roles (Super Admin is the platform role; the other eight live in
each business and can be copied into custom roles with any permission mix in
Settings → Roles):

| Role | Slug | In short |
| --- | --- | --- |
| Super Admin | platform flag | Runs the central SaaS platform (`/admin`) |
| Organization Admin | `owner` / `admin` | Everything in the workspace (owner also account billing) |
| Branch Manager | `tech-branch-manager` | All modules except settings & deletes; branch-scoped login limits to one branch |
| Department Manager | `department-manager` | People, projects, tasks, attendance, leave, timesheets, expense approval for their departments |
| Project Manager | `tech-project-manager` | Projects, members, tasks; approves timesheets on their projects |
| Team Leader | `team-leader` | Assigns tasks, sees team attendance, approves team timesheets |
| Employee | `employee` | Own tasks & projects, attendance, leave, timesheets, expense claims |
| Accountant | `accountant` | Invoices, payments, refunds, expenses, subscriptions, finance reports |
| HR Manager | `hr-manager` | Employees, documents, departments & teams, attendance, leave, timesheets |

Permissions follow `tech.<module>.<action>` with separate create / read / update /
delete where the spec asks for CRUD: `customer`, `lead`, `project`, `task`,
`employee`, `invoice`; plus `team.read|manage`, `attendance.self|read|manage`,
`timesheet.submit|read|approve`, `payment.manage`, `expense.submit|read|manage|approve`,
`subscription.read|manage`, `report.read|export`, `settings.manage`, `dashboard.view`,
`data.department`, `data.all` (45 in total). Navigation, module cards and every API
route check the same keys.

## Data model

Reused platform tables are in **bold**; `tech_*` tables are new. Phase 1 adds
`tech_files`; the rest arrive with their phase.

```mermaid
erDiagram
  Business ||--o{ Customer : has
  Business ||--o{ Lead : has
  Business ||--o{ Project : has
  Business ||--o{ Employee : has
  Customer ||--o| TechCustomerProfile : "category, status, owner"
  Customer ||--o{ TechContact : contacts
  Customer ||--o{ TechAddress : addresses
  Lead ||--o{ TechLeadFollowUp : "follow-ups"
  Lead }o--o| Customer : "converts to"
  Project ||--o{ TechProjectMember : members
  Project ||--o{ Task : tasks
  Task ||--o{ TechTaskComment : comments
  Task ||--o{ TechTaskAssignee : "extra assignees"
  TechDepartment ||--o{ TechTeam : teams
  TechTeam ||--o{ TechTeamMember : members
  Employee }o--o| TechDepartment : "belongs to"
  Employee ||--o{ Attendance : days
  Employee ||--o{ TechLeave : leave
  Employee ||--o{ TechTimesheet : weeks
  TechTimesheet ||--o{ TechTimesheetEntry : "hours per project/task"
  Customer ||--o{ Invoice : billed
  Invoice ||--o{ Payment : payments
  Payment ||--o{ TechRefund : refunds
  Business ||--o{ Expense : expenses
  TechRecurringExpense ||--o{ Expense : generates
  TechPlan ||--o{ TechSubscription : plan
  Customer ||--o{ TechSubscription : subscribes
  TechSubscription ||--o{ TechSubscriptionRenewal : renewals
  TechSubscription ||--o{ Invoice : "recurring bills"
  TechFile }o--|| Business : "logo, documents, attachments, receipts"
  TechActivity }o--|| Business : "history of any record"
```

| Spec entity | Table | Notes |
| --- | --- | --- |
| Users, Organizations, Memberships | **users, accounts, businesses, memberships** | An organisation workspace = a business |
| IndustryCategories, OSProducts, OrganizationProducts | **industries** + `tech-products.ts` registry | Product follows `Business.industryKey`; registry in code, mirrored in web |
| Roles, Permissions, RolePermissions, UserRoles, Sessions | **roles, permissions, role_permissions, memberships, refresh_tokens** | |
| OrganizationSettings | **businesses.settings.tech** (JSON, validated) + name / legalName / currency / timezone columns | |
| Branches | **branches** | |
| Departments, Teams | `tech_departments`, `tech_teams`, `tech_team_members` | Phase 3 |
| Employees, EmployeeProfiles, EmployeeDocuments | **employees** (+ department / team / manager columns), documents in `tech_files` | Phase 3 |
| Customers, CustomerAddresses, CustomerContacts, CustomerNotes, CustomerActivities | **customers** + `tech_customer_profiles` (code, type, category, status, owner, branch, tax id, tags), `tech_addresses`, `tech_contacts`, `tech_activities` | Phase 2 |
| Leads, LeadSources, LeadAssignments, LeadFollowUps, LeadActivities | **leads, lead_sources** + `tech_lead_profiles` (status, priority, expected close, created by), `tech_lead_follow_ups`, `tech_activities` | Phase 2 |
| Projects, ProjectMembers | **projects** + `tech_project_profiles` (status, budget, actual completion, created by), `tech_project_members` | Phase 2 |
| Tasks, TaskAssignments, TaskComments, TaskAttachments, TaskActivities | **tasks** + `tech_task_profiles` (status, category, start, estimate, created by), `tech_task_assignees`, `tech_task_comments`, `tech_files`, `tech_activities` | Phase 2 |
| Attendance, LeaveRecords | **attendance, time_entries** (check-in / breaks / check-out) + `tech_leaves` | Phase 3 |
| Timesheets, TimesheetEntries | `tech_timesheets`, `tech_timesheet_entries` | Phase 3 |
| Invoices, InvoiceItems, Payments, PaymentMethods, Refunds | **invoices** (items JSON, + discount), **payments** (advances have no invoice) + `tech_refunds`; methods are a setting | Phase 4 |
| Expenses, ExpenseCategories, ExpenseApprovals | **expenses** (+ status, submitter, approver) + `tech_recurring_expenses`; categories are a setting | Phase 4 |
| CustomerSubscriptions, SubscriptionPlans, SubscriptionPayments, SubscriptionRenewals | `tech_plans`, `tech_subscriptions`, `tech_subscription_renewals`; payments through invoices | Phase 4 |
| Subscriptions, SubscriptionPlans (platform) | central SaaS billing, untouched | |
| Notifications, NotificationPreferences | **notifications** + org toggles in settings (per-user prefs in Phase 5) | |
| AuditLogs, ActivityLogs, FileAttachments | **audit_logs**, `tech_activities`, `tech_files` | |

**Status fields the platform enums lack.** The spec's lead *Negotiation*, project
*Not started* and task *In review* / *Cancelled* live on the `tech_*_profiles`
rows. The platform status is kept in step (Negotiation → PROPOSAL, Converted →
WON, Not started → PLANNING, In progress → ACTIVE, In review → IN_PROGRESS,
Cancelled task → DONE), so shared views such as the management overview keep
working and no other product's pipeline changes. Rows made by other modules
without a profile fall back to the platform status.

Money is stored in whole currency units (`Int`) like the rest of the platform.
Numbering (`INV-0001`, `PRJ-0001`, `EMP-001`) uses the prefixes in settings and the
shared `nextNumber()` helper inside the creating transaction.

## API (Phase 1)

All under `/api`, bearer token + `X-Business-Id`, product `tech` required.

| Method & path | Permission | |
| --- | --- | --- |
| `GET /tech/workspace` | `tech.dashboard.view` | Organisation, product identity, modules this user can open, roles & data scope |
| `GET /tech/products` | `tech.dashboard.view` | The 12-product registry, active one marked |
| `GET /tech/settings` | `tech.dashboard.view` | Organisation + all settings sections + logo |
| `PUT /tech/settings` | `tech.settings.manage` | Any subset of sections (`organization`, `profile`, `tax`, `invoice`, `project`, `task`, `lead`, `employee`, `expense`, `subscription`, `notifications`, `workspace`); each is merged and validated |
| `POST /tech/settings/logo` | `tech.settings.manage` | multipart `file`: PNG / JPG / WEBP ≤ 2 MB |
| `DELETE /tech/settings/logo` | `tech.settings.manage` | |
| `GET /tech/files/:id/raw?exp&sig[&dl=1]` | signed link | Logo / attachment bytes |

Users, roles, branches and audit use the existing platform routes
(`/memberships`, `/rbac/roles`, `/branches`, `/audit`).

## API (Phase 2)

The services apply the data scope to every list, count, detail and write
(ALL / DEPARTMENT / OWN, plus branch limits). A record outside it answers 404.

| Method & path | Permission | |
| --- | --- | --- |
| `GET /tech/dashboard` | `tech.dashboard.view` | Counts, revenue / expenses / outstanding (finance permissions only), 6-month chart, deadlines, project health, employee performance, recent activity |
| `GET /tech/people` | `tech.dashboard.view` | Members for assignment pickers |
| `GET /tech/customers` · `POST` · `GET/PATCH/DELETE /:id` | `tech.customer.read / create / update / delete` | Search, status / type / category / owner filters, sort, paging, status counts. Detail adds contacts, addresses, projects, leads, invoices & payments (`tech.invoice.read`). Delete is refused when invoices or payments exist |
| `GET /tech/customers/options` | any of customer.read, project.create/update, lead.update | Picker |
| `POST /tech/customers/:id/contacts` · `PATCH/DELETE /tech/contacts/:id` | `tech.customer.update` | One primary contact |
| `POST /tech/customers/:id/addresses` · `PATCH/DELETE /tech/addresses/:id` | `tech.customer.update` | Default address is copied to `Customer.address` |
| `GET /tech/leads` · `POST` · `GET/PATCH/DELETE /:id` | `tech.lead.*` | Filters: status, open / closed, priority, source, assignee, unassigned, follow-up overdue / today / upcoming / none. Status counts. A source typed by name is created on first use; the first follow-up is booked from settings |
| `GET /tech/leads/analytics?from&to` · `GET /tech/leads/sources` | `tech.lead.read` | Totals, conversion rate, pipeline / won value, days to convert, by status / source / assignee, lost reasons, monthly new vs converted |
| `POST /tech/leads/:id/follow-ups` · `PATCH /tech/follow-ups/:id` | `tech.lead.update` | Complete with an outcome and book the next one in one call |
| `POST /tech/leads/:id/convert` · `/reject` · `/reopen` | `tech.lead.update` | Convert to a new or existing customer, optionally with a project. Reject needs a reason |
| `GET /tech/projects` · `POST` · `GET/PATCH/DELETE /:id` | `tech.project.*` | Filters: status, open / closed, priority, customer, manager, member, past due. Detail: members, task breakdown, task-based progress hint, effort, spent / invoiced / received. Completing sets progress 100 and the actual completion date. Delete removes the project's tasks |
| `GET /tech/projects/options` | any of project.read, task.read | Picker |
| `POST /tech/projects/:id/members` · `DELETE …/members/:userId` | `tech.project.update` | |
| `GET /tech/tasks` · `POST` · `GET/PATCH/DELETE /:id` | `tech.task.*` | Filters: status, open / closed, priority, project, assignee, mine, category, due overdue / today / week / none. Several assignees. Staff without `tech.task.create` can only change the status of their own tasks |
| `POST /tech/tasks/:id/comments` · `PATCH/DELETE /tech/comments/:id` | `tech.task.update` | Authors edit their own comments |
| `GET/POST /tech/activities` · `DELETE /:id` | module read / update | Notes and logged calls, emails, meetings and messages on any record, plus SYSTEM history. A customer's history rolls up its leads, projects and tasks |
| `GET/POST /tech/attachments` · `DELETE /:id` | module read / update | Files on any record (MIME + magic-byte check, 15 MB, 100 per record) |

**Notifications** (in-app, each switchable in Settings): new lead / customer /
project, lead and task assignment, added to a project, and from the scheduler
(every 10 minutes, deduplicated): tasks due today or tomorrow, overdue tasks
(if *remind overdue* is on), projects due within 3 days or late, and lead
follow-ups due within the hour or missed.

Later phases add `/tech/employees`, `/tech/departments`, `/tech/teams`, `/tech/attendance`,
`/tech/leave`, `/tech/timesheets`, `/tech/invoices`, `/tech/payments`,
`/tech/refunds`, `/tech/expenses`, `/tech/plans`, `/tech/subscriptions`,
`/tech/reports/*` and `/tech/dashboard`.

## Folders

```
apps/api/src/tech/
  tech-products.ts     registry of the 12 products (+ module list)
  tech-common.ts       settings shape & defaults, audit helper
  tech.dto.ts          request validation
  tech.service.ts      workspace, settings, logo
  tech.controller.ts   /tech routes + signed file route
  tech-access.ts       data scope, visibility filters, status mapping, history & notify helpers
  tech-crm.service.ts  customers, contacts, addresses
  tech-leads.service.ts  leads, follow-ups, convert / reject, analytics
  tech-projects.service.ts  projects & members
  tech-tasks.service.ts  tasks, assignees, comments
  tech-records.service.ts  notes / history / attachments on any record
  tech-dashboard.service.ts  the dashboard
  tech-scheduler.service.ts  deadline & follow-up reminders
  tech-work.dto.ts / tech-work.controller.ts  Phase 2 validation & routes
  tech.module.ts
apps/api/prisma/migrations/9g_tech_os/   TECH department, tech_* tables
apps/web/src/app/(app)/tech/             pages (/tech, /tech/settings, …)
apps/web/src/components/tech/            shared tech UI: shared.tsx (product mark), work.tsx (pickers,
                                         pills, filters, notes, files, charts), forms.tsx (modals)
apps/web/src/lib/tech-products.ts        registry mirror (keep in sync)
apps/web/src/lib/tech-nav.ts             the 15 modules in the sidebar
apps/web/src/lib/tech-types.ts           API shapes
apps/web/src/lib/nav-state.tsx           collapsible / mobile sidebar (all products)
```

## Running locally

Nothing new to configure: no new environment variables (files use the existing
`FILE_STORAGE_DIR` and `FILE_SIGNING_KEY` / `JWT_ACCESS_SECRET`).

```bash
pnpm install
cd apps/api
npx prisma migrate deploy && npx ts-node prisma/apply-rls.ts && npx ts-node prisma/seed.ts
pnpm dev                       # API on :4000
cd ../web && pnpm dev          # web on :3000
```

Register with a *Computer & Programming* business type, or (from Phase 6) use the
demo login on `/demoac`.

## Testing

Phase 2 was checked on a fresh PostgreSQL database with an API end-to-end run of
93 checks covering:
- the CRM, with validation and magic-byte file checks;
- the lead lifecycle (Negotiation kept apart from Proposal, follow-ups, reject / reopen, convert with project, analytics);
- projects and tasks;
- data scope for owner, project manager, employee, team leader (same department) and accountant;
- tenant isolation and the dashboard per role;
- platform-status sync, checked in the database;
- the audit trail.

The Phase 1 suite still passes (49). The scheduler sweep was run directly: it
sends task, project and follow-up reminders, and a second sweep adds none.
Pages were checked in headless Chrome as owner and as employee, at desktop and
phone width, with no console errors and no sideways scroll.

Phase 1 was checked on a fresh PostgreSQL database (all migrations, RLS and full
seed) with an API end-to-end run of 49 checks: product identity for two products,
the 12-product registry, role provisioning (and no other product's roles),
product gating (a retail business gets 403), cross-tenant refusal, settings merge,
trimming and validation (8 bad inputs), logo upload with magic-byte check, signed
links and tampering, employee RBAC (no settings), and audit entries. The web app
passes `next build`; pages were checked in headless Chrome at desktop width,
with the sidebar collapsed, and at phone width (no sideways scroll).
