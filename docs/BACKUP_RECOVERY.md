# Backup and recovery

**What to keep:** the database and the uploaded files. The code is in the repository. Keep the environment settings in a password manager.

**Every night:** `npm run db:backup`. It writes a compressed copy, checks that it can be read, saves uploads from a local folder beside it, and keeps the latest 30. Copy the folder to a second place outside the server. Supabase's paid plans also make daily copies. Its free plan does not, so run the script there too. Files in Supabase Storage need their own copy.

**Restore:**

```bash
createdb hotel_restored
pg_restore --no-owner -d postgres://.../hotel_restored backups/hotel-DATE.dump
tar -xzf backups/hotel-DATE-media.tgz -C storage      # only when uploads are local
```

Check it before switching: the number of reservations, today's arrivals, and the sum of successful payments. Then point `DATABASE_URL` at it and restart.

**After a restore:** compare payments since the backup with Chapa's dashboard and the bank statement, and re-enter bookings made since then from guests' confirmation messages and the printed arrivals list.

**Tried on 30 December 2026:** a copy of the demo database was restored into an empty one. Reservations, payment total, calendar entries and audit entries matched, and the restored copy still refused a double booking. The full copy took under a second for about 630 bookings.

**Practise once a month.** A backup nobody has restored is a guess.

**If the internet fails at the hotel:** print the front desk list and room calendar each morning. Write bookings on paper, then enter them with their true dates.

**If a login is stolen:** Logins and roles, Disable. That ends every session at once. Then read the activity log for that person.
