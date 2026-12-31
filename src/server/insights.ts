import Anthropic from "@anthropic-ai/sdk";
import { addDays, fmtDate, today } from "@/lib/dates";
import { D, fmtMoney } from "@/lib/money";
import { byCategory, collected, forecast, kpis, moneySummary } from "./analytics";
import { sql } from "./db";
import { reportError } from "./audit";

export interface Insight { tone: "good" | "watch" | "act"; title: string; text: string; link?: string }

/** Every figure is computed here from the database. Nothing below this function may introduce a number. */
export async function facts() {
  const t = today();
  const [cur, prev, next, money, cats, fc] = await Promise.all([kpis(addDays(t, -30), addDays(t, -1)), kpis(addDays(t, -60), addDays(t, -31)), kpis(t, addDays(t, 13)), moneySummary(), byCategory(addDays(t, -30), addDays(t, -1)), forecast(30)]);
  const got = (await collected(addDays(t, -30), addDays(t, -1))).reduce((a, x) => a.plus(x.amount), D(0));
  const [ops] = await sql`select (select count(*) from reservations where created_at > now()-interval '30 days')::int as bookings, (select count(*) from reservations where status='cancelled' and cancelled_at > now()-interval '30 days')::int as cancelled,
    (select count(*) from inventory_items where is_active and on_hand <= reorder_level)::int as low, (select count(*) from inventory_batches where remaining>0 and expires_on <= current_date + 14)::int as expiring,
    (select count(*) from maintenance_requests where status in ('open','scheduled','in_progress') and created_at < now()-interval '7 days')::int as old_repairs,
    (select count(*) from guest_requests where status='open')::int as requests, (select round(extract(epoch from avg(completed_at-started_at))/60) from housekeeping_tasks where completed_at > now()-interval '30 days' and started_at is not null)::int as clean_minutes`;
  return { cur, prev, next, money, cats, fc, got: got.toFixed(2), ops: ops as any };
}
export async function insights(): Promise<{ list: Insight[]; tokens: Record<string, string> }> {
  const f = await facts(), list: Insight[] = [], t = today();
  const tokens: Record<string, string> = {
    occupancy_30d: `${f.cur.occupancy}%`, occupancy_previous: `${f.prev.occupancy}%`, adr_30d: fmtMoney(f.cur.adr), revpar_30d: fmtMoney(f.cur.revpar), collected_30d: fmtMoney(f.got), outstanding: fmtMoney(f.money.outstanding),
    booked_next_14d: `${f.next.occupancy}%`, bookings_30d: String(f.ops.bookings), cancellations_30d: String(f.ops.cancelled), low_stock_items: String(f.ops.low), open_requests: String(f.ops.requests),
  };
  if (!f.cur.sold && !f.ops.bookings) return { list: [{ tone: "watch", title: "Not enough history yet", text: "Insights appear once the hotel has real bookings to learn from." }], tokens };
  const diff = D(f.cur.occupancy).minus(f.prev.occupancy).toDecimalPlaces(1);
  if (f.prev.sold) list.push({ tone: diff.gte(0) ? "good" : "watch", title: `Occupancy is ${diff.gte(0) ? "up" : "down"} ${diff.abs()} points`, text: `${f.cur.occupancy}% over the last 30 nights, against ${f.prev.occupancy}% in the 30 before.` });
  if (f.next.occupancy < 40) {
    const quiet = [...f.next.days].sort((a, b) => a.sold - b.sold)[0];
    list.push({ tone: "act", title: "The next two weeks have room to sell", text: `${f.next.occupancy}% of rooms are booked. The quietest night is ${fmtDate(quiet.day)}, with ${quiet.sold} of ${quiet.sellable} rooms sold. A short offer could help.`, link: "/admin/manage/coupons" });
  } else list.push({ tone: "good", title: "The next two weeks are filling", text: `${f.next.occupancy}% of rooms are already booked through ${fmtDate(addDays(t, 13))}.` });
  if (D(f.money.outstanding).gt(0)) list.push({ tone: "act", title: `${fmtMoney(f.money.outstanding)} still to collect`, text: "Unpaid balances on confirmed, current and past stays.", link: "/admin/reservations?payment=due" });
  const top = f.cats.find((c) => c.nights > 0), idle = f.cats.filter((c) => c.nights === 0);
  if (top) list.push({ tone: "good", title: `${top.name} earns the most`, text: `${top.nights} nights and ${fmtMoney(top.revenue)} in 30 days.${idle.length ? ` ${idle.map((i) => i.name).join(", ")} sold nothing in that time.` : ""}` });
  if (f.ops.bookings >= 10 && f.ops.cancelled / f.ops.bookings > 0.2) list.push({ tone: "watch", title: "Cancellations are high", text: `${f.ops.cancelled} of ${f.ops.bookings} recent bookings were cancelled or expired. Check whether guests are abandoning payment.` });
  if (f.ops.low) list.push({ tone: "act", title: `${f.ops.low} stock items need reordering`, text: "They are at or below the reorder level.", link: "/admin/inventory" });
  if (f.ops.expiring) list.push({ tone: "act", title: `${f.ops.expiring} batches expire within two weeks`, text: "Use them first or plan a special.", link: "/admin/inventory" });
  if (f.ops.old_repairs) list.push({ tone: "watch", title: `${f.ops.old_repairs} repairs are more than a week old`, text: "Rooms under repair cannot earn.", link: "/admin/maintenance" });
  return { list, tokens };
}

/**
 * Optional written summary. The model sees figures only as named placeholders and must refer to them that way;
 * the server fills them in. Any digit in its reply means it tried to state a figure itself, so the reply is thrown away.
 */
export const summaryReady = () => !!process.env.ANTHROPIC_API_KEY;
export function safeFill(text: string, tokens: Record<string, string>): string | null {
  const names = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
  if (names.some((n) => !(n in tokens))) return null;
  if (/\d/.test(text.replace(/\{\{\w+\}\}/g, "")) || /\b(one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million|half|double|twice|triple|percent)\b/i.test(text)) return null;
  return text.replace(/\{\{(\w+)\}\}/g, (_, n) => tokens[n]);
}
export async function writtenSummary(): Promise<{ text: string } | { error: string }> {
  if (!summaryReady()) return { error: "The written summary needs an ANTHROPIC_API_KEY." };
  const { list, tokens } = await insights();
  try {
    const client = new Anthropic();
    const res = await client.beta.messages.create({
      model: process.env.AI_MODEL ?? "claude-opus-5-6", max_tokens: 16000, output_config: { effort: "low" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      system: "You brief the manager of a small hotel in Ethiopia. Write one plain paragraph of at most four sentences: what matters most and what to do today. Refer to every figure only by its placeholder, exactly as given, such as {{occupancy_30d}}. Never write a digit, a number word, or a comparison you were not given. You cannot change bookings and must not suggest that you did.",
      messages: [{ role: "user", content: JSON.stringify({ figures: tokens, findings: list.map((i) => ({ urgency: i.tone, title: i.title, detail: i.text })) }) }],
    } as never) as Anthropic.Beta.BetaMessage;
    if (res.stop_reason !== "end_turn") return { error: "No summary could be written just now." };
    const text = safeFill(res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim(), tokens);
    return text ? { text } : { error: "The draft stated a figure that was not checked, so it was discarded. The findings below are unaffected." };
  } catch (e) {
    await reportError("insights", e);
    return { error: e instanceof Anthropic.RateLimitError ? "The AI service is busy. Try again in a minute." : "The AI service could not be reached." };
  }
}
