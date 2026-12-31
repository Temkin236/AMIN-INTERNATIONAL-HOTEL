# Test report, 30 December 2026

Production build, Node 22, PostgreSQL 16, Chrome, demo data. **83 code tests and 43 browser tests pass. None are skipped.** No known vulnerabilities in the packages the site runs on (`npm audit`).

## Passed

| Area | What was shown |
|---|---|
| Double booking | 30 guests booked 3 rooms at the same moment: 3 succeeded, 27 were told politely. The database also refuses an overlap written directly |
| Prices | Worked out on the server. A price sent by the browser is ignored. 20,000 awkward amounts add up to the cent |
| Successful payment | Confirms only after a signed message and a check with the provider |
| Failed, abandoned, pending payment | Never confirms. The guest can retry |
| Duplicate messages | Ten copies at once count once |
| False messages | Unsigned, wrongly signed, altered, wrong amount and wrong currency are all refused |
| Refunds | Need approval, cannot exceed what was paid, and two approvals at once send one refund |
| Roles | Each of the 10 roles was refused on every endpoint outside its permissions. Visitors and guests were refused on all staff endpoints |
| Attacks | SQL injection, cross-site writes, password guessing, floods, disguised uploads, spreadsheet formulas, audit log changes |
| A stay | Walk-in, check-in, laundry, payment, check-out, invoice, cleaning task |
| Restaurant and stock | Till, kitchen, charge to room, recipe use, no negative stock, deliveries counted once |
| Pages | 16 public pages in 3 languages, on desktop and phone: no errors, no sideways scrolling, every picture described |
| Accessibility | 9 public and 10 dashboard pages pass the WCAG AA rules a machine can check |
| Speed, mid-range phone on 1.6 Mbit/s | Main content in 0.8 to 1.8 seconds, almost no page movement |
| Slow connection, 640 kbit/s | Headline readable in under 2 seconds |
| Load, on the test machine | 40 visitors at once: 443 room searches a second, 95% within 113 ms, no errors |
| Backup | Restored into an empty database, and the figures matched |

## Failed, then fixed

| Found | Fix |
|---|---|
| Finance and Insights pages crashed | Two database queries corrected |
| Build would have needed a live database | Queries are now prepared when used |
| Housekeeping managers could read colleagues' private notes and phone numbers through the API | Removed for that role |
| Dashboard tables pushed phone screens sideways | Fixed on all pages |
| Weak contrast on sold-out rooms, wrong table roles in the room calendar | Fixed |
| Booking page jumped while loading on phones | Space is now reserved |
| Two browser tests failed on a second run | The booking limit of 10 per address in 10 minutes had correctly stopped them. Tests now use their own address |

## Not verified

These need accounts, people or devices that were not available.

1. **Chapa** against its real test system. Only a stand-in was used.
2. **telebirr** in any form.
3. **Email, SMS and WhatsApp delivery**, and **Facebook and Instagram posting**. The code is there, no message or post was sent.
4. **Supabase and Vercel.** The site ran on a local server and local PostgreSQL.
5. **Written summary by Claude.** The guard is tested, a live reply is not.
6. **Amharic and Afaan Oromo quality.**
7. **Safari, Firefox and real phones**, and use with a screen reader by a person.
8. **Ethiopian tax compliance.** Not claimed.
9. An outside security review.
