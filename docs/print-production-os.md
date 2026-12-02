# Print & Production OS

The eleventh industry product, for seven Advertising & Marketing sub-industries:
Printer, Printer – Digital, Printer – Large Format, Printer – Offset, Embroidery,
Promotional Products and Sign Company. Product key `print`, web routes `/print`,
API `/api/print`, permissions `print.*` (department `PRINT`), migration
`9h_print_os`. Like Retail OS, its dashboard sits on top of the sidebar and its
modules are in the Operations dropdown.

Version 1 is the core: dashboard, customers, price list, estimates, job tickets
with stages, proofs, files, delivery, invoices and payments. Purchases,
materials inventory, machine maintenance and reports come in a later round.

## Workflow

```
Estimate (DRAFT) ─ send ─▶ QUOTED ─ customer approved ─▶ CONFIRMED (job ticket, due date)
                                  └─ declined ─▶ DECLINED (reopen → DRAFT)
CONFIRMED → PROOFING → PRE_PRESS → PRODUCTION → FINISHING → READY → DELIVERED
```

- **Pricing**: each product is priced per piece, per square foot (width × height)
  or per 1,000 stitches, with quantity slabs, add-ons (per piece, per sq ft or
  once per line), a set-up charge (plates, screens, digitising) and a minimum
  quantity. The server computes every line; `POST /print/price` previews it.
- **Changing a sent estimate** returns it to draft. Prices lock once pre-press
  starts or the invoice is raised.
- **Proofs**: versions with an optional file (some shops send proofs on
  WhatsApp and only record them). Staff record who approved or asked for
  changes. A job cannot enter pre-press until the latest proof is approved,
  unless *proof required* is switched off (print-ready files supplied).
- **Stage names** differ by business type (Digitising / Embroidery / Trimming &
  packing for embroidery; Drawings / Fabrication / Installed for sign makers…)
  and can be renamed in settings. Each type also gets its own starter price list
  and machine list (`src/print/print-common.ts`).
- **Billing**: one invoice per order, any time after approval (advance billing),
  then part payments by cash, UPI, card, bank transfer or cheque. Cancelling
  voids an unpaid invoice; a paid one must be refunded first.

## Roles

| Role | Slug | Can |
| --- | --- | --- |
| Admin / Owner | `owner`, `admin` | Everything |
| Shop Manager | `print-manager` | Everything in Print OS, staff, branches |
| Front Desk / Estimator | `print-front-desk` | Customers, estimates, approvals, proofs, delivery, billing |
| Designer (pre-press) | `prepress-designer` | Every job: proofs, files, moving stages |
| Machine Operator | `print-operator` | Only jobs assigned to them, one stage at a time |
| Accountant | `accountant` | Invoices and payments |

## Tables

`print_products`, `print_orders`, `print_order_items`, `print_proofs`,
`print_files`, `print_order_events` (all with `businessId` and RLS). Customers,
invoices (`category = 'PRINT'`) and payments are the platform tables.

## Testing

Checked on a fresh PostgreSQL database with a 49-check end-to-end run:
- pricing, with slabs, set-up and add-ons;
- validation and the minimum quantity;
- estimate → approval → proof (changes, then approved) → stages → delivery;
- the proof gate, the price lock, the invoice and part payment;
- operator scope and the one-stage rule;
- tenant isolation, the dashboard, audit, and demo sample data.

Pages were checked in headless Chrome at desktop and phone width.

## Home Automation

`advertising-and-marketing.home-automation` runs **Property Services OS**, with
its own installation services and checklists (template group `automation` in
`src/property-services/ps-common.ts`, job label "Installation"). Its /demoac
tile opens its own demo workspace, not the cleaning showcase.
