# Retail OS

Retail OS is the industry product for every business in the **Retail** category
(fashion, jewellery, electronics, furniture, home, beauty and perfume, books,
gifts, hardware and building materials, office supplies, sports and the rest).
It switches on automatically from the business's industry (`retail.*`); there
is no separate app. Product key `retail`, web routes `/retail/*`, API routes
`/api/retail/*`, permissions `retail.*`, migration `9d_retail_os`.

## What it does

| Area | Backend (`apps/api/src/retail`) | Web (`/retail`) |
| --- | --- | --- |
| Dashboard | `analytics.service.ts` | `/retail` |
| Products, variants, images, CSV import/export | `catalog.service.ts` | `/retail/products` |
| Inventory: stock per location, holds, transfers, adjustments, batches/expiry, serials | `inventory.service.ts`, `stock.ts` | `/retail/inventory` |
| Unified orders (store, WhatsApp, website, Instagram, Facebook, marketplace, wholesale) | `orders.service.ts`, `sales-core.ts`, `pricing.ts` | `/retail/orders` |
| POS, cash register shifts, split payments, receipts | `pos.service.ts` | `/retail/pos` |
| WhatsApp inbox, templates, automatic order messages | `whatsapp/*` | `/retail/whatsapp`, `/retail/whatsapp-orders` |
| Customers, loyalty, store credit, feedback, consent | `customers.service.ts` | API ready; screen next release |
| Suppliers, purchase orders, goods received, supplier payments | `suppliers.service.ts` | API ready; screen next release |
| Deliveries, proof of delivery | `delivery.service.ts` | API ready; screen next release |
| Returns, refunds, replacements | `returns.service.ts` | API ready; screen next release |
| Finance, P&L, GST summary, reports (CSV) | `analytics.service.ts` | API ready; screen next release |
| Promotions, coupons, WhatsApp campaigns | `promotions.service.ts` | API ready; screen next release |
| Settings | `settings.service.ts` | `/retail/settings` |

## Money, stock and consistency

- Money is stored as exact `DECIMAL` (paise) and quantities to 3 places (kg,
  litres). Retail responses convert decimals to numbers (`DecimalInterceptor`).
- Every stock change is one conditional SQL `UPDATE` inside the business
  transaction (`stock.ts`), so two tills cannot sell the last unit. A database
  `CHECK` (`onHand >= 0`, `0 <= reserved <= onHand`) is the last line of defence.
- Stock policy (Retail Settings → Orders & stock): when an order **holds** stock
  (pending confirmation / confirmed) and when it is **taken off the shelf**
  (confirmed … delivered). Counter sales deduct immediately. Cancelling releases
  the hold or restocks; returns restock resaleable items only.
- Confirmed orders get a Finance invoice (`category RETAIL`); payments are
  mirrored to Finance payments, supplier payments and refunds to Finance
  expenses, so the generic Finance and Management dashboards stay correct.

## WhatsApp Business (official Cloud API)

Retail OS only uses Meta's official WhatsApp Business Cloud API. There is no
unofficial automation or browser scraping.

**Platform setup (once, by the platform owner)**

1. Create a Meta app (type Business) at developers.facebook.com and add the
   WhatsApp product.
2. Set server env vars (`.env.production`):
   - `WHATSAPP_APP_SECRET`: App settings → Basic → App secret.
   - `WHATSAPP_VERIFY_TOKEN`: any long random string.
   - `INTEGRATION_SECRETS_KEY`: `openssl rand -base64 32` (encrypts tokens; back it up).
3. In the app's WhatsApp → Configuration, set the callback URL to
   `https://<your-domain>/api/retail/whatsapp/webhook`, use the verify token
   from step 2, and subscribe to the **messages** field.

**Each retail business**

1. Add its number to a WhatsApp Business Account in Meta Business Manager.
2. Create a system user with full control of that WhatsApp account and generate
   a permanent token (`whatsapp_business_messaging`, `whatsapp_business_management`).
   If the business owns the WABA itself, it must also add the platform's Meta app
   to the WABA (or the WABA must belong to the platform's business portfolio) so
   webhooks for that number reach the platform app.
3. Retail Settings → WhatsApp: paste the Phone number ID, WhatsApp Business
   Account ID and token. The token is verified with Meta, then encrypted;
   it is never sent back to the browser.
4. Create message templates in WhatsApp Manager, then press **Sync templates**.
   Choose UTILITY templates for automatic order updates outside the 24-hour window.

**How messages flow**

- Webhook (`webhook.controller.ts`): verifies `X-Hub-Signature-256` against the
  raw request body, stores the event once (sha256 dedupe), and replies 200 at once.
- Worker (`worker.service.ts`, every 3 s, safe with several API instances):
  turns events into conversations and messages, matches the customer by phone
  or creates one, handles STOP / START opt-outs, updates delivery and read
  status, and sends queued messages with retry and backoff (15 s → 1 h, 5 tries).
- Meta's 24-hour rule is enforced: free-form replies only within 24 hours of the
  customer's last message; otherwise an approved template. Automatic order
  updates go only to customers who wrote first or opted in. Campaigns use
  MARKETING templates and go only to opted-in customers who have not opted out.

Set `DISABLE_WHATSAPP_WORKER=true` (or `DISABLE_SCHEDULER=true`) to stop the
background jobs on an instance.

## Payments

v1 records payments by hand (cash, card, UPI, bank transfer, wallet, store
credit, cash on delivery, split payments). No payment gateway is connected; put
the store's UPI ID / bank details in Retail Settings → General so customers
know how to pay.

## Roles

Store Manager, Branch Manager, Sales Executive, Inventory Manager, Purchase
Manager, Accountant, Delivery Person and Customer (portal, the shared `client`
role). Owners and admins have everything. A branch-scoped login sees only the
stores linked to its branch; `retail.data.all` decides whether staff see every
order and chat or only their own.
