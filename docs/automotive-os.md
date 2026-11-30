# Car & Motorcycle OS

The eighth industry product. It switches on for every business in the
**Car & Motorcycle** category (repair, body shop, detailing, tyres, parts,
dealers, rentals, gas stations, driving schools…). Product key `automotive`,
routes `/auto`, permissions `auto.*` (department `AUTOMOTIVE`), migration
`9e_automotive_os`.

## What v1 covers

| Area | What it does |
| --- | --- |
| Dashboard | Vehicles on the floor by stage, overdue jobs, today's bookings, cars vs two-wheelers, money collected, low stock, mechanic workload |
| Customers & vehicles | One customer, many cars and bikes; registration numbers normalised and unique per business; ownership transfer (audited); full service history per vehicle |
| Service bookings | Slots from opening hours × slot length; each slot takes as many vehicles as there are service bays. Booking is serialised per business (advisory lock), so the last bay can't be double-booked. One booking per vehicle per day |
| Job cards | `JC-0001` per business. Check-in (odometer, fuel, complaints) → inspection → estimate → customer approval → repair → quality check → ready → delivered. Every step is a timestamped event with the person's name, plus an audit log entry |
| Estimates | Labour + spare-part lines, discount, GST. Work can't start until the customer approves (setting). Extra work added after approval sends a revised estimate (revision number goes up) |
| Spare parts | Operations inventory items. Parts are taken out of stock when work starts / resumes / goes to QC (only what hasn't been taken yet); removed lines and cancelled jobs put stock back. Optimistic stock updates, never below zero, every change is a stock movement |
| Quality check | Configurable checklist; anything unticked sends the vehicle back for rework. Records who passed it |
| Billing | Invoice from the job card (Finance `Invoice`, category `AUTO_SERVICE`), partial / split payments (cash, card, UPI, bank, cheque), no overpayment. Delivery needs an invoice; an unpaid balance stays on the customer's account |
| Customer portal | Customer logins (role `client`, linked through `Customer.userId`) see only their own vehicles, live repair status, estimates to approve or reject, bookings (book online / cancel) and invoices |

Not in v1 (planned): vehicle sales, rentals, suppliers & purchase orders,
insurance / warranty claims, staff attendance module, detailed reports,
email / SMS notifications.

## Roles

Workshop Manager, Service Advisor, Mechanic (sees only job cards assigned to
them), Quality Inspector, Spare Parts Manager; Accountant gets billing; customers
use the Client role.

## External services

None. Payments are recorded by staff; there is no payment gateway, email or SMS
in this version, so no new environment variables.

## Demo

`auto@drawlead.os` / `Demo123!`: **Speedway Auto Care**, Coimbatore. Every
Car & Motorcycle industry on `/demoac` opens it. Staff logins: `workshop@`,
`advisor@`, `mechanic@`, `mechanic2@`, `qc@`, `parts@`, `accounts.auto@`;
customer portal: `customer.auto@` (all `@drawlead.os`). Customers' own
workshops get the same sample data without logins (`SAMPLE_DATA_VERSION` 6).
