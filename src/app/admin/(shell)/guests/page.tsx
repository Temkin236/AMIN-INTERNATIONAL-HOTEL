import Link from "next/link";
import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { Page, Panel, Table } from "@/components/admin/ui";
import { fmtDate } from "@/lib/dates";
export const metadata = { title: "Guests" };
export default async function Guests({ searchParams }: { searchParams: Promise<{ q?: string; vip?: string }> }) {
  await gate("guests.view"); const { q, vip } = await searchParams, like = q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const rows = await sql`select g.id, g.full_name, g.email::text, g.phone, g.nationality, g.is_vip, count(r.id) filter (where r.status in ('checked_in','checked_out'))::int as stays, max(r.check_in) filter (where r.status in ('checked_in','checked_out')) as last, coalesce((select sum(points) from loyalty_entries l where l.guest_id = g.id), 0)::int as points from guests g left join reservations r on r.guest_id = g.id
    where (${like}::text is null or g.full_name ilike ${like} or g.phone ilike ${like} or g.email::text ilike ${like}) and (${vip ?? null}::text is null or g.is_vip) group by g.id order by max(r.created_at) desc nulls last limit 100`;
  return <Page title="Guests" intro={rows.length === 100 ? "The 100 most recent. Search to find others." : `${rows.length} found`}><form className="flex flex-wrap items-end gap-3" role="search"><label className="block text-sm font-medium">Name, phone or email<input type="search" name="q" defaultValue={q} className="field mt-1 !w-72 max-w-full" /></label><label className="flex h-10 items-center gap-2"><input type="checkbox" name="vip" value="1" defaultChecked={!!vip} className="size-4 accent-forest-700" />VIP only</label><button className="btn btn-forest btn-sm">Search</button></form>
    <Panel flush><Table n={rows.length} empty="No guests match." head={["Guest", "Phone", "Email", "Nationality", ["Stays", "n"], "Last stay", ["Points", "n"]]}>{rows.map((g) => <tr key={g.id}><td><Link className="link font-medium" href={`/admin/guests/${g.id}`}>{g.full_name}</Link>{g.is_vip && <span className="ml-2 text-sm text-gold-dark">VIP</span>}</td><td className="whitespace-nowrap">{g.phone}</td><td>{g.email}</td><td>{g.nationality}</td><td className="n">{g.stays}</td><td className="whitespace-nowrap">{g.last && fmtDate(g.last)}</td><td className="n">{g.points}</td></tr>)}</Table></Panel></Page>;
}
