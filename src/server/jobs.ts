import { sql, tx, type Json } from "./db";
import { expireHolds } from "./booking";
import { recheckPending } from "./payments";
import { flushOutbox, notifyStaff, queueGuest } from "./notify";
import { publishDue } from "./social";
import { reportError } from "./audit";
import { addDays, today } from "@/lib/dates";

async function reminders() {
  const rows = await sql`select id from reservations where status = 'confirmed' and check_in = ${addDays(today(), 1)} and reminder_sent_at is null`;
  for (const r of rows) { await queueGuest("checkin_reminder", r.id); await sql`update reservations set reminder_sent_at = now() where id = ${r.id}`; }
  return rows.length;
}
async function stockWatch() {
  const rows = await sql`select i.name, b.expires_on from inventory_batches b join inventory_items i on i.id = b.item_id where b.remaining > 0 and b.expires_on <= current_date + 7`;
  if (rows.length) await sql`insert into notifications (permission_key, kind, title, body, link) select 'inventory.manage', 'expiry', ${`${rows.length} batches expire within a week`}, ${rows.map((r) => r.name).join(", ").slice(0, 300)}, '/admin/inventory' where not exists (select 1 from notifications where kind = 'expiry' and created_at > now() - interval '20 hours')`;
  return rows.length;
}
async function stayovers() {
  const r = await sql`insert into housekeeping_tasks (room_id, kind) select rr.room_id, 'stayover' from reservation_rooms rr join reservations r on r.id = rr.reservation_id where rr.active and r.status = 'checked_in' and r.check_in < current_date and r.check_out > current_date
    and not exists (select 1 from housekeeping_tasks h where h.room_id = rr.room_id and h.due_on = current_date) returning id`;
  return r.length;
}
const tidy = async () => { await sql`delete from sessions where expires_at < now()`; await sql`delete from rate_limits where window_start < now() - interval '1 day'`; await sql`delete from password_resets where expires_at < now() - interval '1 day'`; await sql`delete from webhook_events where received_at < now() - interval '180 days'`; return true; };

export const JOBS: Record<string, () => Promise<unknown>> = { "recheck-payments": recheckPending, "expire-holds": expireHolds, reminders, "publish-posts": publishDue, "stock-watch": stockWatch, stayovers, outbox: () => flushOutbox(), tidy };

/** One entry point, safe to call as often as you like. An advisory lock lets only one full run work at a time. */
export async function runJobs(only?: string) {
  return tx(async (t) => {
    const [{ ok }] = await t`select pg_try_advisory_xact_lock(8264001) as ok`;
    if (!ok) return { busy: true };
    const result: Record<string, unknown> = {};
    const [{ id }] = await sql`insert into job_runs (job) values (${only ?? "all"}) returning id`;
    for (const [name, fn] of Object.entries(JOBS)) if (!only || only === name) try { result[name] = await fn(); } catch (e) { result[name] = { error: (e as Error).message }; await reportError(`job ${name}`, e); }
    await sql`update job_runs set finished_at = now(), result = ${sql.json(result as Json)} where id = ${id}`;
    if (Object.values(result).some((r: any) => r?.error)) await notifyStaff("settings.manage", "system", "A scheduled job failed", "See System under Settings.", "/admin/settings?tab=system");
    return result;
  });
}
