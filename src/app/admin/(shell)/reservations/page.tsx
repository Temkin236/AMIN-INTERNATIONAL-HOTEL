import Link from "next/link";
import { gate } from "@/server/gate";
import { searchReservations } from "@/server/api";
import { Page, Panel, Status, Table } from "@/components/admin/ui";
import { fmtDate } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { words } from "@/lib/words";
export const metadata = { title: "Reservations" };
type Q = Record<string, string | undefined>;
export default async function Reservations({ searchParams }: { searchParams: Promise<Q> }) {
  const u = await gate("reservations.view"), q = await searchParams, r = await searchReservations(q), pages = Math.max(1, Math.ceil(r.total / r.size));
  const url = (x: Q) => "/admin/reservations?" + new URLSearchParams(Object.entries({ ...q, ...x }).filter((e) => e[1]) as [string, string][]);
  return <Page title="Reservations" intro={`${r.total} found`} actions={u.can("reports.view") && <a className="btn btn-line btn-sm" href="/api/v1/exports/reservations">Export CSV</a>}>
    <form className="grid grid-cols-2 items-end gap-3 md:flex md:flex-wrap" role="search"><label className="col-span-2 text-sm font-medium md:w-64">Guest, phone or reference<input name="q" type="search" defaultValue={q.q} className="field mt-1" /></label>
      <label className="text-sm font-medium">Status<select name="status" defaultValue={q.status ?? ""} className="field mt-1"><option value="">Any</option>{["pending", "confirmed", "checked_in", "checked_out", "cancelled", "no_show"].map((s) => <option key={s} value={s}>{words(s)}</option>)}</select></label>
      <label className="text-sm font-medium">Payment<select name="payment" defaultValue={q.payment ?? ""} className="field mt-1"><option value="">Any</option><option value="due">Balance due</option>{["paid", "partial", "unpaid", "failed", "refunded"].map((s) => <option key={s} value={s}>{words(s)}</option>)}</select></label>
      <label className="text-sm font-medium">Staying from<input type="date" name="from" defaultValue={q.from} className="field mt-1" /></label><label className="text-sm font-medium">to<input type="date" name="to" defaultValue={q.to} className="field mt-1" /></label>
      <button className="btn btn-forest btn-sm">Search</button><Link href="/admin/reservations" className="link px-2 py-2 text-sm">Clear</Link></form>
    <Panel flush><Table n={r.rows.length} empty="No reservations match. Clear the filters to see them all." head={["Guest", "Stay", "Room", "Status", ["Total", "n"], ["Balance", "n"], "Payment", "Source"]}>{r.rows.map((x) => <tr key={x.id}><td><Link href={`/admin/reservations/${x.id}`} className="link font-medium">{x.full_name}</Link>{x.is_vip && <span className="ml-2 text-sm text-gold-dark">VIP</span>}<div className="text-sm text-ink-soft">{x.ref}{x.group_name && `, ${x.group_name}`}</div></td><td className="whitespace-nowrap">{fmtDate(x.check_in, { day: "numeric", month: "short" })} – {fmtDate(x.check_out, { day: "numeric", month: "short", year: "numeric" })}<div className="text-sm text-ink-soft">{x.nights} night{x.nights === 1 ? "" : "s"}, {x.adults + x.children} guest{x.adults + x.children === 1 ? "" : "s"}</div></td><td>{x.rooms}</td><td><Status v={x.status} /></td><td className="n">{fmtMoney(x.due)}</td><td className="n">{["cancelled", "no_show"].includes(x.status) ? "" : fmtMoney(x.balance)}</td><td>{x.status === "cancelled" ? "" : <Status v={x.payment_status} />}</td><td>{words(x.source)}</td></tr>)}</Table></Panel>
    {pages > 1 && <nav aria-label="Pages" className="flex items-center justify-between"><span>Page {r.page} of {pages}</span><span className="flex gap-2">{r.page > 1 && <Link className="btn btn-line btn-sm" href={url({ page: String(r.page - 1) })}>Newer</Link>}{r.page < pages && <Link className="btn btn-line btn-sm" href={url({ page: String(r.page + 1) })}>Older</Link>}</span></nav>}
  </Page>;
}
