# Environment settings

Set these where the site is hosted, never in the code. Anything left out simply switches its feature off, and Settings, System shows what is connected.

| Name | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL address. On Supabase use the pooler address |
| `APP_URL` | Yes | The site's public address, such as `https://example.com`. Used in emails, payment returns and share links |
| `CRON_SECRET` | Yes | A long random text the scheduler must send. Without it scheduled jobs refuse to run |
| `DATABASE_POOL` | No | Connections per server copy, 10 by default. Keep it at 3 or more |
| `ERROR_WEBHOOK_URL` | No | Receives a short JSON note for every server error |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET` | For Chapa | From the Chapa dashboard. Both are needed before Chapa is offered |
| `CHAPA_BASE_URL` | No | Only for tests |
| `TELEBIRR_BASE_URL`, `_CHECKOUT_URL`, `_FABRIC_APP_ID`, `_APP_SECRET`, `_MERCHANT_APP_ID`, `_SHORT_CODE`, `_PRIVATE_KEY`, `_PUBLIC_KEY` | For telebirr | From Ethio telecom after the merchant agreement. Each name starts with `TELEBIRR` |
| `SMTP_URL`, `EMAIL_FROM` | For email | Such as `smtps://user:pass@host:465` and `Amin International Hotel <stay@example.com>` |
| `AFROMESSAGE_TOKEN`, `_URL`, `_IDENTIFIER`, `_SENDER` | For SMS | Each name starts with `AFROMESSAGE` |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` | For WhatsApp | The template must be approved by Meta and take one text value |
| `META_PAGE_TOKEN`, `META_PAGE_ID`, `INSTAGRAM_USER_ID`, `META_GRAPH_VERSION` | For automatic posts | Facebook Page and linked professional Instagram account |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | On Vercel | Where uploads are kept. The bucket should be private |
| `STORAGE_DIR` | Own server | Folder for uploads, `storage` by default. Back it up |
| `ANTHROPIC_API_KEY`, `AI_MODEL` | No | Turns on the written summary under Insights. The default model, `claude-opus-5-6`, needs an account with 30-day data retention. If it declines a request, the service falls back to another Claude model |
| `PAYMENTS_SANDBOX`, `SANDBOX_SECRET` | Tests only | `PAYMENTS_SANDBOX=1` offers a pretend payment page that **confirms bookings without money**. Never set it on the real site |
| `ALLOW_DEMO`, `DEMO_PASSWORD` | Tests only | Allow the demo data script |
| `INSECURE_COOKIES` | Tests only | Lets sign-in work over plain http in a production build |
| `ADMIN_PASSWORD` | No | Used once by `admin:create` instead of a random password |
| `BACKUP_DIR`, `KEEP` | No | Backup folder and how many to keep, 30 by default |
