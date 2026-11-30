# Property Services OS

The ninth industry product. It covers the 15 **Real Estate Services** businesses
that Real Estate OS doesn't: cleaning, carpet / upholstery and window cleaning,
commercial cleaning, waste disposal, home inspection, real estate inspector,
appraisal, home staging, maintenance / caretaker, planning consultant, tax
exemption, title services, electricity & gas dealers and Other. Product key
`property-services`, routes `/services` (API `/psvc`), permissions `psvc.*`
(department `PROPERTY_SERVICES`), migration `9f_property_services_os`.

## Workflow

Request (office or customer portal) → quote → customer accepts (portal or
recorded by staff) → scheduled visit with a team → on site: checklist →
completed → invoice → payments → customer rating.

- **Quotes:** lines priced from the service catalogue (per job, sq ft, room,
  visit, trip…), discount, GST, validity. Changing a sent or accepted quote
  withdraws it; it has to be sent again (revision number goes up). Scheduling
  needs an accepted quote unless the business turns that off (quick pickups and
  service calls).
- **Team schedule:** a lead plus helpers. No one can be on two jobs that
  overlap; bookings are serialised per business so two coordinators can't
  double-book the same person. Day timeline per team member.
- **Checklist:** copied from the service when the job is scheduled. A job
  can't be completed with unticked checks unless the remarks explain why.
- **Billing:** invoice from the job (Finance `Invoice`, category
  `PROPERTY_SERVICE`), partial / split payments recorded by staff, no overpayment.
- **Portal:** customer logins (Client role, `Customer.userId`) see only their own
  jobs: request a service, accept / decline quotes, see the visit date and team,
  invoices, and rate completed work.

## Per business type

Each type starts with its own services, prices, checklists and wording ("Job",
"Pickup", "Inspection", "Valuation", "Project", "Case", "Service call"); the
business edits them under Service Settings. Templates live in
`apps/api/src/property-services/ps-common.ts`.

Not in v1 (by decision): recurring contracts / AMCs, client-facing inspection or
valuation reports, photos.

## Roles

Service Manager, Service Coordinator, Field Technician (sees only jobs they're
on); Accountant gets billing; customers use Client.

## External services

None, so no new environment variables.

## Demo

`services@drawlead.os` / `Demo123!`: **Urban Nest Property Services**, Chennai
(cleaning, inspection and home maintenance). Every one of the 15 industries on
`/demoac` opens it. Staff: `servicemanager@`, `coordinator@`, `tech@`, `tech2@`,
`tech3@`, `accounts.services@`; portal: `client.services@` (all `@drawlead.os`).
New sign-ups get sample data for their own type (`SAMPLE_DATA_VERSION` 7).
