# Testing

```bash
npm run typecheck
createdb hotel_test
npm test                                   # code tests. Wipes TEST_DATABASE_URL on every run, and refuses one without "test" in its name
npx playwright install chromium            # or set CHROME_PATH
npm run test:e2e                           # needs a running site with demo data and PAYMENTS_SANDBOX=1
npx playwright test --project=desktop staff
node tests/load.mjs 8 40                   # seconds, clients
```

Never point `BASE_URL` at the real site: these tests make bookings.

| Folder | Covers |
|---|---|
| `tests/unit` | Money, dates, roles, uploads, email escaping, translations, the guard on written summaries |
| `tests/integration` | The real API against a real PostgreSQL: double booking, coupons, holds, webhooks, refunds, every role on every endpoint, SQL injection, check-in to invoice, till, stock, cash day |
| `tests/e2e` | A real browser: guest booking, staff work, all public pages in three languages, accessibility, slow phone |

`tests/integration/payments.test.ts` runs a small stand-in that answers the way Chapa's documentation describes. It proves our side only.
