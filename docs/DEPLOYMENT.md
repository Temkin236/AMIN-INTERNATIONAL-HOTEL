# Going live

A demonstration copy is online with sample data and pretend payments. These are the steps for the real site.

## Before the first guest

- [ ] The hotel confirmed name, address, phone, email, TIN, check-in times (Settings, Hotel)
- [ ] Real room categories, rooms and prices entered, sample ones removed
- [ ] VAT, service charge, deposit and cancellation rules confirmed by the owner and accountant
- [ ] Booking terms and privacy text read by a lawyer
- [ ] Amharic and Afaan Oromo read by native speakers ([list](CONTENT_REVIEW.md))
- [ ] Real photographs uploaded
- [ ] One real payment and one refund tried ([Payments](PAYMENTS.md))
- [ ] `PAYMENTS_SANDBOX` and `ALLOW_DEMO` are not set
- [ ] A backup has been restored once on another machine

## Option A: Vercel and Supabase

1. Create a new Supabase project for the hotel, in a region close to Ethiopia. Copy the pooler address (port 6543 for the site). Run `alter role YOUR_ROLE set timezone = 'Africa/Addis_Ababa'` once, because the pooler ignores the app's own setting and daily totals depend on it.
2. On your computer, with `DATABASE_URL` set to it: `npm run db:migrate`, `npm run db:seed`, `npm run admin:create -- owner@example.com "Name"`.
3. In Supabase Storage create a **private** bucket named `hotel`.
4. Import the repository in Vercel and add the [environment settings](ENVIRONMENT.md).
5. Add the domain, set `APP_URL` to it, and deploy again.
6. Scheduler: the hotel needs the jobs every five minutes. `vercel.json` asks for once a day because the free plan allows no more. Either use a paid plan and change the schedule to `*/5 * * * *`, or have any scheduler call `https://YOUR-SITE/api/cron` with the header `Authorization: Bearer CRON_SECRET`. Lapsed room holds are also cleared whenever a guest searches or books, and messages are sent at once, but reminders, payment re-checks and scheduled posts depend on this.

Vercel's free plan is for non-commercial use, so a real hotel needs a paid plan. Vercel also limits an upload to about 4.5 MB. Shrink photographs first, or use option B for video.

## Option B: your own server

Node 22, PostgreSQL 15 or newer, and nginx or Caddy in front for https.

```bash
npm ci && npm run build && npm run db:migrate && npm run db:seed
npm run start        # keep it running with systemd
```

The proxy must **replace** `X-Forwarded-For` with the visitor's real address and pass `Host` through. Request limits depend on it. Add to cron:

```
*/5 * * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://YOUR-SITE/api/cron
15 2 * * *   cd /srv/hotel && npm run db:backup
```

`npm run smoke` after a build opens the pages against the real database and fails if one hangs. On Vercel, add it to the end of the build command.

## Updating

Back up, deploy to a test copy, run the tests, then `npm run db:migrate` and deploy. To go back, redeploy the earlier version. Migrations only add things, so the older version keeps working.

## Watching it

`/api/health` answers 200 when the site and database work. Point an uptime service at it. Settings, System shows connections, failed messages, the last scheduled run and recent errors.
