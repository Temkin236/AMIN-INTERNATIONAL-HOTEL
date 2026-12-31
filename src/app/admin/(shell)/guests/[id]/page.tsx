import Link from "next/link";
import { notFound } from "next/navigation";
import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { DL, Page, Panel, Stats, Status, Table } from "@/components/admin/ui";
import { AForm } from "@/components/admin/act";
import { fmtDate } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { words } from "@/lib/words";
export const metadata = { title: "Guest" };
export default async function Guest({ params }: { params: Promise<{ id: string }> }) {
  const u = await gate("guests.view"), { id } = await params, secret = u.can("guests.sensitive"); if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [[g], stays, points, reviews] = await Promise.all([sql`select * from guests where id = ${id}`, sql`select r.id, r.ref, r.status, r.check_in, r.check_out, b.due, b.paid from reservations r join reservation_balances b on b.reservation_id = r.id where r.guest_id = ${id} order by r.check_in desc limit 60`, sql`select points, reason, created_at from loyalty_entries where guest_id = ${id} order by created_at desc limit 30`, sql`select v.rating, v.title, v.body, v.status from reviews v join reservations r on r.id = v.reservation_id where r.guest_id = ${id}`]);
  if (!g) notFound();
  const done = stays.filter((s) => ["checked_in", "checked_out"].includes(s.status));
  return <Page title={<>{g.full_name}{g.is_vip && <span className="ml-3 font-sans text-sm font-semibold text-gold-dark">VIP</span>}</>} intro={`Guest since ${fmtDate(g.created_at)}`}>
    <Stats className="grid-cols-2 md:grid-cols-4" items={[{ label: "Stays", value: done.length }, { label: "Paid in total", value: fmtMoney(stays.reduce((a, s) => a + Number(s.paid), 0), "ETB", 0) }, { label: "Loyalty points", value: points.reduce((a, p) => a + p.points, 0) }, { label: "Cancelled or no-show", value: stays.filter((s) => ["cancelled", "no_show"].includes(s.status)).length }]} />
    <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]"><div className="space-y-8"><Panel title="Stays" flush><Table n={stays.length} empty="No stays yet." head={["Booking", "Dates", "Status", ["Total", "n"]]}>{stays.map((s) => <tr key={s.id}><td>{u.can("reservations.view") ? <Link className="link" href={`/admin/reservations/${s.id}`}>{s.ref}</Link> : s.ref}</td><td>{fmtDate(s.check_in)} – {fmtDate(s.check_out)}</td><td><Status v={s.status} /></td><td className="n">{fmtMoney(s.due)}</td></tr>)}</Table></Panel>
      {reviews.map((r, i) => <Panel key={i} title={`Review, ${r.rating} of 5`}><p className="font-medium">{r.title}</p><p className="mt-1">{r.body}</p></Panel>)}
      {points.length > 0 && <Panel title="Points" flush><Table n={1} empty="" head={["When", "Why", ["Points", "n"]]}>{points.map((p, i) => <tr key={i}><td>{fmtDate(p.created_at)}</td><td>{p.reason}</td><td className="n">{p.points}</td></tr>)}</Table></Panel>}</div>
      <div className="space-y-8">{secret && <Panel title="Identity document"><DL items={[["Type", g.id_type ? words(g.id_type) : "Not recorded"], ["Number", g.id_number]]} /></Panel>}
        {u.can("reservations.manage") ? <Panel title="Details"><AForm method="PATCH" to={`/guests/${id}`} cols fields={[{ name: "fullName", label: "Full name", defaultValue: g.full_name, full: true }, { name: "phone", label: "Phone", defaultValue: g.phone }, { name: "email", label: "Email", type: "email", defaultValue: g.email }, { name: "nationality", label: "Nationality", defaultValue: g.nationality }, { name: "isVip", label: "VIP guest", type: "check", defaultValue: g.is_vip }, { name: "preferences", label: "Preferences", type: "area", rows: 2, defaultValue: g.preferences }, ...(secret ? [{ name: "notes", label: "Private notes", type: "area", rows: 3, defaultValue: g.notes }] : [])]} /></Panel> : <Panel title="Details"><DL items={[["Phone", g.phone], ["Email", g.email], ["Nationality", g.nationality]]} /></Panel>}</div></div></Page>;
}
