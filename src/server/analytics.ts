import { sql } from "./db";
import { D, round2, sum } from "@/lib/money";
import { addDays, eachNight, nightsBetween, today } from "@/lib/dates";

const SOLD = () => sql`r.status in ('confirmed','checked_in','checked_out')`;

/** One row per day: rooms sold, rooms sellable, and room revenue net of discount, before service charge and VAT. */
export async function dailyRooms(from: string, to: string) {
  return sql<{ day: string; sold: number; sellable: number; revenue: string }[]>`
    with d as (select generate_series(${from}::date, ${to}::date, '1 day')::date as day),
    n as (select (x->>'date')::date as day, count(*) as sold,
        sum((x->>'price')::numeric * case when r.subtotal > 0 then (r.subtotal - r.discount) / r.subtotal else 1 end * case when (r.rate_snapshot->'billing'->>'pricesIncludeTax')::boolean then 1 / nullif((1 + (r.rate_snapshot->'billing'->>'servicePercent')::numeric/100) * (1 + (r.rate_snapshot->'billing'->>'vatPercent')::numeric/100), 0) else 1 end) as revenue
      from reservation_rooms rr join reservations r on r.id = rr.reservation_id, jsonb_array_elements(rr.nightly) x
      where rr.active and ${SOLD()} and (x->>'date')::date >= rr.check_in and ((x->>'date')::date < rr.check_out or r.status <> 'checked_out') group by 1)
    select d.day, coalesce(n.sold, 0)::int as sold,
      ((select count(*) from rooms where is_active and housekeeping <> 'out_of_service') - (select count(*) from room_blocks b where b.active and daterange(b.starts_on, b.ends_on) @> d.day))::int as sellable,
      round(coalesce(n.revenue, 0), 2)::text as revenue
    from d left join n on n.day = d.day order by d.day`;
}
export async function kpis(from: string, to: string) {
  const days = await dailyRooms(from, to);
  const sold = days.reduce((a, d) => a + d.sold, 0), sellable = days.reduce((a, d) => a + Math.max(0, d.sellable), 0), revenue = sum(days.map((d) => d.revenue));
  return { days, sold, sellable, revenue: round2(revenue), occupancy: sellable ? D(sold).div(sellable).times(100).toDecimalPlaces(1).toNumber() : 0, adr: sold ? round2(revenue.div(sold)) : "0.00", revpar: sellable ? round2(revenue.div(sellable)) : "0.00" };
}
/** Money that actually arrived, less refunds, per day. */
export async function collected(from: string, to: string) {
  return sql<{ day: string; amount: string }[]>`select d.day::date as day, (coalesce(p.a,0) - coalesce(f.a,0))::text as amount from generate_series(${from}::date, ${to}::date, '1 day') d(day)
    left join (select paid_at::date as day, sum(amount_etb) a from payments where status='succeeded' group by 1) p on p.day = d.day
    left join (select completed_at::date as day, sum(amount_etb) a from refunds where status='completed' group by 1) f on f.day = d.day order by 1`;
}
export async function overview() {
  const t = today(), month = t.slice(0, 8) + "01";
  const [now] = await sql`select
    (select count(*) from rooms where is_active)::int as rooms,
    (select count(*) from reservation_rooms rr join reservations r on r.id=rr.reservation_id where rr.active and r.status='checked_in')::int as occupied,
    (select count(*) from reservation_rooms rr join reservations r on r.id=rr.reservation_id where rr.active and r.status in ('pending','confirmed') and r.check_in = ${t})::int as reserved,
    (select count(*) from rooms where is_active and housekeeping in ('dirty','in_progress'))::int as cleaning,
    (select count(*) from rooms where is_active and housekeeping in ('maintenance','out_of_service'))::int as maintenance,
    (select count(*) from rooms rm where is_active and housekeeping not in ('maintenance','out_of_service') and not exists (select 1 from room_calendar c where c.room_id=rm.id and c.during @> ${t}::date))::int as available,
    (select count(*) from reservations where status='confirmed' and check_in = ${t})::int as arrivals,
    (select count(*) from reservations where status='checked_in' and check_out = ${t})::int as departures,
    (select coalesce(sum(adults+children),0) from reservations where status='checked_in')::int as guests,
    (select count(*) from reservations where status='pending')::int as pending,
    (select count(*) from guest_requests where status='open')::int as requests,
    (select count(*) from inventory_items where is_active and on_hand <= reorder_level)::int as low_stock,
    (select count(*) from payments where status='pending' and payer_reference is not null)::int as transfers`;
  return { now: now as unknown as Record<string, number>, month, today: t };
}
export async function moneySummary() {
  const t = today();
  const [r] = await sql`with m as (select paid_at::date as d, amount_etb as a from payments where status='succeeded' union all select completed_at::date, -amount_etb from refunds where status='completed')
    select coalesce(sum(a) filter (where d = ${t}),0)::text as today, coalesce(sum(a) filter (where d > ${addDays(t, -7)}),0)::text as week, coalesce(sum(a) filter (where date_trunc('month', d) = date_trunc('month', ${t}::date)),0)::text as month,
      coalesce(sum(a) filter (where date_trunc('year', d) = date_trunc('year', ${t}::date)),0)::text as year, coalesce(sum(a),0)::text as total from m`;
  const [p] = await sql`select (select count(*) from payments where status='pending')::int as pending, (select count(*) from payments where status='failed' and created_at > now() - interval '30 days')::int as failed,
    (select coalesce(sum(amount_etb),0) from refunds where status='completed')::text as refunded, (select count(*) from reservation_balances b join reservations r on r.id=b.reservation_id where b.payment_status='paid' and r.status in ('confirmed','checked_in','checked_out'))::int as paid_bookings,
    (select coalesce(sum(b.balance),0) from reservation_balances b join reservations r on r.id=b.reservation_id where r.status in ('confirmed','checked_in','checked_out') and b.balance > 0)::text as outstanding`;
  return { ...(r as any), ...(p as any) } as Record<"today" | "week" | "month" | "year" | "total" | "refunded" | "outstanding", string> & Record<"pending" | "failed" | "paid_bookings", number>;
}
export const byMethod = (from: string, to: string) => sql<{ method: string; amount: string; n: number }[]>`select method, sum(amount_etb - refunded_etb)::text as amount, count(*)::int as n from payments where status='succeeded' and paid_at::date between ${from} and ${to} group by 1 order by 2 desc`;
export const byCategory = (from: string, to: string) => sql<{ name: string; nights: number; revenue: string }[]>`
  select ty.name->>'en' as name, count(x)::int as nights, coalesce(round(sum((x->>'price')::numeric * case when r.subtotal>0 then (r.subtotal-r.discount)/r.subtotal else 1 end),2),0)::text as revenue
  from room_types ty left join (reservation_rooms rr join reservations r on r.id=rr.reservation_id and ${SOLD()} cross join lateral jsonb_array_elements(rr.nightly) x) on rr.room_type_id=ty.id and rr.active and (x->>'date')::date between ${from} and ${to}
  group by ty.id order by sum((x->>'price')::numeric) desc nulls last`;
export const bookingsPerDay = (from: string, to: string) => sql<{ day: string; n: number }[]>`select d.day::date as day, count(r.id)::int as n from generate_series(${from}::date, ${to}::date, '1 day') d(day) left join reservations r on r.created_at::date = d.day and r.status <> 'cancelled' group by 1 order by 1`;
export const months = () => sql<{ month: string; rooms: string; restaurant: string; expenses: string }[]>`
  select to_char(m, 'YYYY-MM') as month,
    (select coalesce(sum(amount_etb-refunded_etb),0) from payments where status='succeeded' and reservation_id is not null and date_trunc('month', paid_at)=m)::text as rooms,
    (select coalesce(sum(amount_etb-refunded_etb),0) from payments where status='succeeded' and order_id is not null and date_trunc('month', paid_at)=m)::text as restaurant,
    (select coalesce(sum(amount),0) from expenses where voided_at is null and date_trunc('month', spent_on::timestamptz)=m)::text as expenses
  from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), '1 month') m order by 1`;

/**
 * Occupancy forecast: rooms already on the books, plus the average late pick-up seen for the same weekday over
 * the last eight weeks. Fully explainable, and it says so when there is too little history to trust.
 */
export async function forecast(days = 30) {
  const t = today(), to = addDays(t, days - 1);
  const ahead = await dailyRooms(t, to);
  const hist = await sql<{ dow: number; lead: number; picked: number }[]>`
    select extract(dow from n.day)::int as dow, l.lead, count(*) filter (where r.created_at::date > n.day::date - l.lead)::int as picked
    from (values (1),(3),(7),(14),(30)) l(lead), generate_series(${addDays(t, -56)}::date, ${addDays(t, -1)}::date, '1 day') n(day)
    left join (reservation_rooms rr join reservations r on r.id=rr.reservation_id and ${SOLD()}) on rr.active and daterange(rr.check_in, rr.check_out) @> n.day::date group by 1,2`;
  const [{ first }] = await sql`select min(check_in) as first from reservations r where ${SOLD()}`;
  const history = first ? Math.min(56, Math.max(0, nightsBetween(first, t))) : 0;
  const past = await kpis(addDays(t, -30), addDays(t, -1));
  return {
    enough: history >= 28, history,
    days: ahead.map((d, i) => {
      const dow = new Date(d.day + "T00:00:00Z").getUTCDay(), lead = [1, 3, 7, 14, 30].find((l) => i <= l) ?? 30;
      const pick = (hist.find((h) => h.dow === dow && h.lead === lead)?.picked ?? 0) / 8;
      const expected = Math.min(d.sellable, d.sold + (history >= 28 ? pick : 0));
      return { day: d.day, booked: d.sold, sellable: d.sellable, expected: Math.round(expected * 10) / 10, revenue: round2(D(d.revenue).plus(D(Math.max(0, expected - d.sold)).times(past.adr))) };
    }),
  };
}

export async function dailyReport(date: string) {
  const k = await kpis(date, date);
  const [c] = await sql`select (select count(*) from check_ins where at::date=${date})::int as check_ins, (select count(*) from check_outs where at::date=${date})::int as check_outs, (select count(*) from reservations where created_at::date=${date})::int as new_bookings,
    (select count(*) from reservations where cancelled_at::date=${date} and status='cancelled')::int as cancellations, (select count(*) from reservations where status='no_show' and check_in=${date})::int as no_shows,
    (select count(*) from housekeeping_tasks where completed_at::date=${date})::int as rooms_cleaned, (select count(*) from maintenance_requests where created_at::date=${date})::int as maintenance_opened,
    (select count(*) from restaurant_orders where closed_at::date=${date} and status in ('paid','charged'))::int as orders, (select coalesce(sum(total),0) from restaurant_orders where closed_at::date=${date} and status in ('paid','charged'))::text as restaurant_sales,
    (select coalesce(sum(amount),0) from expenses where voided_at is null and spent_on=${date})::text as expenses`;
  return { date, occupancy: k.occupancy, sold: k.sold, sellable: k.sellable, adr: k.adr, revpar: k.revpar, room_revenue: k.revenue, collected: (await collected(date, date))[0].amount, methods: await byMethod(date, date), ...(c as any) } as Record<string, any>;
}
export { eachNight };
