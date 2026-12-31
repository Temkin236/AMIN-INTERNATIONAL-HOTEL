import Link from "next/link";
import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { fmtDate, fmtTime } from "@/lib/dates";
import { words } from "@/lib/words";
import { Page, Panel, Table } from "@/components/admin/ui";
export const metadata = { title: "Activity log" };
export default async function Audit({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await gate("audit.view"); const { q = "", page: p } = await searchParams, page = Math.max(1, Number(p) || 1), like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await sql`select * from audit_logs where ${q} = '' or actor_label ilike ${like} or action ilike ${like} or entity ilike ${like} or entity_id ilike ${like} order by at desc, id desc limit 51 offset ${(page - 1) * 50}`;
  return <Page title="Activity log" intro="Every change, who made it and when. Entries cannot be edited or deleted, even in the database."><form className="flex gap-3" role="search"><input type="search" name="q" defaultValue={q} aria-label="Search the log" placeholder="Person, action or record" className="field !w-80 max-w-full" /><button className="btn btn-forest btn-sm">Search</button></form>
    <Panel flush><Table n={rows.length} empty="Nothing matches." head={["When", "Who", "What", "Detail"]}>{rows.slice(0, 50).map((a) => <tr key={a.id}><td className="whitespace-nowrap">{fmtDate(a.at)}, {fmtTime(a.at)}</td><td>{a.actor_label}<div className="text-sm text-ink-soft">{a.ip}</div></td><td><span className="font-medium">{words(a.action)}</span>, {words(a.entity).toLowerCase()}{a.entity === "reservation" && <Link className="link ml-2 text-sm" href={`/admin/reservations/${a.entity_id}`}>Open</Link>}</td><td>{Object.keys(a.detail ?? {}).length > 0 && <details><summary className="text-sm text-ink-soft">Show</summary><pre className="mt-2 max-w-xl whitespace-pre-wrap break-words text-xs">{JSON.stringify(a.detail, null, 1)}</pre></details>}</td></tr>)}</Table></Panel><div className="flex gap-2">{page > 1 && <Link className="btn btn-line btn-sm" href={`?q=${encodeURIComponent(q)}&page=${page - 1}`}>Newer</Link>}{rows.length > 50 && <Link className="btn btn-line btn-sm" href={`?q=${encodeURIComponent(q)}&page=${page + 1}`}>Older</Link>}</div></Page>;
}
