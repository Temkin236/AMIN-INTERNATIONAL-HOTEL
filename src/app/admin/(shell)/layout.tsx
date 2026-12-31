import { gate } from "@/server/gate";
import { navFor } from "@/server/nav";
import { unread } from "@/server/api";
import { getSettings } from "@/server/settings";
import { sql } from "@/server/db";
import { Shell } from "@/components/admin/shell";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await gate();
  const [n, s, [c]] = await Promise.all([unread(u), getSettings(), sql`select (select count(*) from guest_requests where status = 'open')::int as requests, (select count(*) from inquiries where status = 'new')::int as inquiries, (select count(*) from payments where status = 'pending' and payer_reference is not null)::int as transfers`]);
  return <Shell nav={navFor(u.can, { "/admin/frontdesk": c.requests, "/admin/manage/inquiries": c.inquiries, "/admin/payments": c.transfers })} user={{ name: u.name, role: u.roleName ?? "Staff" }} unread={n} search={u.can("reservations.view")} create={u.can("reservations.manage")} demo={s.demo.enabled}>{children}</Shell>;
}
