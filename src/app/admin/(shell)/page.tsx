import { redirect } from "next/navigation";
import Link from "next/link";
import { gate } from "@/server/gate";
import { can, currentUser } from "@/server/auth";
import { navFor } from "@/server/nav";
import { bookingsPerDay, byCategory, byMethod, collected, kpis, moneySummary, overview } from "@/server/analytics";
import { sql } from "@/server/db";
import { addDays, fmtDate, fmtTime, today } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { METHODS, Page, Panel, Stats, Status, Table } from "@/components/admin/ui";
import { AutoRefresh } from "@/components/admin/act";
import { Chart } from "@/components/admin/charts";
import { words } from "@/lib/words";
const birr = (x: string) => <><span className="mr-1 text-sm">ETB</span>{fmtMoney(x, "", 0).trim()}</>;
export default async function Overview() {
  const me = await currentUser();
  if (me && !can(me, "dashboard.view")) { const first = navFor((p) => can(me, p))[0]?.items[0]; if (first) redirect(first.href); }
  const u = await gate("dashboard.view"), t = today(), money = u.can("finance.view"), sh = (d: string) => fmtDate(d, { day: "numeric", month: "short" });
  const [{ now }, k, past, sum, coll, trend, cats, meth, arrivals, staff, orders] = await Promise.all([overview(), kpis(addDays(t, -29), addDays(t, 14)), kpis(addDays(t, -29), t), money ? moneySummary() : null, money ? collected(addDays(t, -29), t) : [], bookingsPerDay(addDays(t, -29), t), money ? byCategory(addDays(t, -29), t) : [], money ? byMethod(addDays(t, -29), t) : [],
    sql`select r.id, r.ref, g.full_name, g.is_vip, r.status, r.eta, r.check_in, r.check_out, (select string_agg(rm.number, ', ') from reservation_rooms rr join rooms rm on rm.id = rr.room_id where rr.reservation_id = r.id and rr.active) as rooms from reservations r join guests g on g.id = r.guest_id where (r.status = 'confirmed' and r.check_in = ${t}) or (r.status = 'checked_in' and r.check_out = ${t}) order by r.check_in = ${t} desc, r.eta limit 12`,
    sql`select count(*)::int as n from attendance where clock_out is null`, sql`select action, entity, actor_label, at from audit_logs where actor_id is not null and action not in ('sign_in') order by at desc limit 7`]);
  const pct = now.rooms ? Math.round((now.occupied / now.rooms) * 100) : 0;
  return <Page title={`Selam, ${u.name.split(" ")[0]}`} intro={fmtDate(t, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}><AutoRefresh seconds={60} />
    <Stats className="grid-cols-2 md:grid-cols-4 xl:grid-cols-8" items={[{ label: "Rooms", value: now.rooms, note: `${pct}% occupied` }, { label: "Occupied", value: now.occupied, note: `${now.guests} guests` }, { label: "Free tonight", value: now.available, href: "/admin/calendar" }, { label: "Reserved today", value: now.reserved }, { label: "Arrivals left", value: now.arrivals, href: "/admin/frontdesk" }, { label: "Departures left", value: now.departures, href: "/admin/frontdesk" }, { label: "To clean", value: now.cleaning, href: "/admin/housekeeping" }, { label: "Out of order", value: now.maintenance, href: "/admin/housekeeping", alert: now.maintenance > 0 }]} />
    {(now.pending + now.requests + now.transfers + now.low_stock > 0) && <Panel title="Waiting for someone"><ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">{([[now.pending, "bookings to approve or awaiting payment", "/admin/reservations?status=pending", "reservations.view"], [now.requests, "guest requests", "/admin/frontdesk", "frontdesk.use"], [now.transfers, "transfers to check", "/admin/payments", "payments.manage"], [now.low_stock, "stock items to reorder", "/admin/inventory", "inventory.view"]] as const).filter((x) => x[0] > 0 && u.can(x[3])).map(([n, l, h]) => <li key={l}><Link href={h} className="group flex items-baseline gap-3 py-1"><span className="display text-2xl text-terra-dark">{n}</span><span className="link">{l}</span></Link></li>)}</ul></Panel>}
    {sum && <Stats className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5" items={[{ label: "Collected today", value: birr(sum.today) }, { label: "Last 7 days", value: birr(sum.week) }, { label: "This month", value: birr(sum.month) }, { label: "This year", value: birr(sum.year) }, { label: "Still to collect", value: birr(sum.outstanding), href: "/admin/reservations?payment=due", alert: Number(sum.outstanding) > 0 }]} />}
    <div className="grid gap-8 xl:grid-cols-2">
      {money && <Panel title="Money collected, last 30 days"><Chart title="Money collected per day" kind="money" data={coll.map((c) => ({ x: sh(c.day), v: Number(c.amount) }))} series={[{ key: "v", label: "Collected", area: true }]} /></Panel>}
      <Panel title="Occupancy" actions={<span className="text-sm text-ink-soft">{past.occupancy}% over 30 nights</span>}><Chart title="Occupancy by night" kind="pct" max={100} mark={sh(t)} data={k.days.map((d) => ({ x: sh(d.day), v: d.sellable ? Math.round((d.sold / d.sellable) * 100) : 0 }))} series={[{ key: "v", label: "Rooms sold", area: true }]} /></Panel>
      <Panel title="New bookings per day"><Chart title="New bookings per day" type="bar" height={220} data={trend.map((d) => ({ x: sh(d.day), v: d.n }))} series={[{ key: "v", label: "Bookings" }]} /></Panel>
      {money && <Panel title="Room revenue by category, 30 nights"><Chart title="Room revenue by category" type="hbar" kind="money" height={220} first="Category" data={cats.map((c) => ({ x: c.name, v: Number(c.revenue) }))} series={[{ key: "v", label: "Revenue" }]} /></Panel>}
    </div>
    <div className="grid gap-8 xl:grid-cols-[1.6fr_1fr]">
      <Panel title="Arriving and leaving today" flush><Table n={arrivals.length} empty="Nobody is due in or out today." head={["Guest", "Room", "What", "Time"]}>{arrivals.map((r) => <tr key={r.id}><td><Link className="link font-medium" href={`/admin/reservations/${r.id}`}>{r.full_name}</Link>{r.is_vip && <span className="ml-2 text-sm text-gold-dark">VIP</span>}<div className="text-sm text-ink-soft">{r.ref}</div></td><td>{r.rooms}</td><td><Status v={r.status} label={r.status === "confirmed" ? "Arriving" : "Leaving"} /></td><td>{r.status === "confirmed" ? r.eta || "Not given" : ""}</td></tr>)}</Table></Panel>
      <div className="space-y-8">{money && <Panel title="How guests paid, 30 days" flush><Table n={meth.length} empty="No payments yet." head={["Method", ["Payments", "n"], ["Amount", "n"]]}>{meth.map((m) => <tr key={m.method}><td>{METHODS[m.method]}</td><td className="n">{m.n}</td><td className="n">{fmtMoney(m.amount)}</td></tr>)}</Table></Panel>}
        <Panel title="Recent activity" actions={<span className="text-sm text-ink-soft">{staff[0].n} staff clocked in</span>}>{orders.length ? <ul className="space-y-2.5">{orders.map((a, i) => <li key={i} className="flex justify-between gap-4"><span>{words(a.action)}, {words(a.entity).toLowerCase()}<span className="block text-sm text-ink-soft">{a.actor_label}</span></span><time className="text-sm text-ink-soft">{fmtTime(a.at)}</time></li>)}</ul> : <p className="text-ink-soft">Nothing yet.</p>}</Panel></div>
    </div></Page>;
}
