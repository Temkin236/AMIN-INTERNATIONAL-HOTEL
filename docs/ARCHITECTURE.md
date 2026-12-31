# Architecture

One Next.js app (React, TypeScript, Tailwind) and one PostgreSQL database. The website, the dashboard and the API are the same program, so there is one thing to host and one set of rules.

```
Guest or staff browser
   |  pages (server rendered)          src/app/(site), src/app/admin, src/app/print, src/app/pay
   |  /api/v1/*                        src/app/api/v1 -> src/server/endpoint.ts
   v
Business rules                         src/server/*.ts
   |-> PostgreSQL                      db/migrations
   |-> Payment providers               src/server/payments/{chapa,telebirr,sandbox}.ts
   |-> Email, SMS, WhatsApp, Meta      through the outbound_messages table
Scheduler -> /api/cron                 src/server/jobs.ts
```

## Rules that matter most

**A room cannot be sold twice.** Every reservation and every repair writes to `room_calendar`. An exclusion constraint there makes PostgreSQL itself reject two entries for the same room and overlapping dates. The code also queues bookings for one category, so a guest gets a polite answer and not an error.

**Only the provider decides that money arrived.** `settle()` in `payments/index.ts` is the single path to a successful online payment. It asks the provider directly, compares amount and currency, and locks the payment row, so repeated messages count once. The browser and the webhook body are never trusted.

**Money is never a floating-point number.** Amounts are `numeric` in the database, text in the API and decimal.js in code. `breakdown()` in `src/lib/money.ts` is the only place service charge and VAT are worked out. The price a guest agreed to is stored with the booking.

**Every endpoint states who may call it.** `endpoint({ auth, body, rate, handler })` checks origin, sign-in, permission, limit and input before the handler runs. Pages check again with `gate()`. Permissions come from the database on each request, so a change applies at once.

**The audit log only grows.** A database trigger refuses updates and deletions.

## Main groups of tables

| Group | Tables |
|---|---|
| People | users, sessions, roles, permissions, role_permissions, guests, employees, shifts, attendance, leave_requests |
| Rooms | room_types, rooms, room_images, seasonal_rates, room_blocks, room_calendar |
| Stays | reservations, reservation_rooms, check_ins, check_outs, guest_requests, folio_charges, invoices, reviews |
| Money | payments, payment_transactions, webhook_events, refunds, expenses, other_income, cash_reconciliations, fx_rates |
| Work | housekeeping_tasks, maintenance_requests, lost_and_found, restaurant_orders, restaurant_order_items, inventory_items, inventory_batches, inventory_movements, purchase_orders |
| Outside | media_assets, destinations, experiences, tour_operators, marketing_posts, coupons, promotions, notification_templates, outbound_messages |

The full schema is `db/migrations/0001_schema.sql`. Row level security is on for every table with no policies, which closes Supabase's own public API. Later changes go in new numbered files. `npm run db:migrate` applies each once.

## Adding a simple list

Managed lists (coupons, suppliers, tables and so on) come from one description in `src/lib/resources.ts`: fields, who may see, who may edit. The page, form, validation and API follow from it.
