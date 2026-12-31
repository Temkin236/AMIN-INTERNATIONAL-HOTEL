import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { getSettings } from "@/server/settings";
import { channelStatus } from "@/server/notify";
import { platformStatus } from "@/server/social";
import { providers } from "@/server/payments";
import { summaryReady } from "@/server/insights";
import { JOBS } from "@/server/jobs";
import { templates } from "@/server/templates";
import { fmtDateTime } from "@/lib/dates";
import { words } from "@/lib/words";
import { METHODS, Page, Panel, Status, Table, Tabs } from "@/components/admin/ui";
import { Act } from "@/components/admin/act";
import { About, Bank, Settings, Templates } from "./forms";
export const metadata = { title: "Settings" };
const TABS = [["hotel", "Hotel"], ["billing", "Prices and policies"], ["bank", "Bank transfer"], ["about", "About and facilities"], ["features", "Features"], ["messages", "Guest messages"], ["system", "System"]] as const;
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await gate("settings.manage"); const { tab: q } = await searchParams, tab = TABS.some((t) => t[0] === q) ? q! : "hotel", s = await getSettings(); let body;
  if (tab === "hotel") body = <Settings k="hotel" v={s.hotel} note="These details appear on the website, on invoices and in messages. Leave a field empty rather than guess." fields={[["name", "Hotel name"], ["tagline", "Tagline"], ["phone", "Phone"], ["whatsapp", "WhatsApp number"], ["email", "Email"], ["address", "Address"], ["lat", "Latitude"], ["lng", "Longitude"], ["checkInTime", "Check-in opens", "time"], ["checkOutTime", "Check-out by", "time"], ["tin", "TIN"], ["confirmed", "The hotel has confirmed these details", "check"]]} />;
  else if (tab === "billing") body = <Settings k="billing" v={s.billing} note="Existing bookings keep the terms they were made under. Ask your accountant to confirm the tax and service charge before you go live." fields={[["vatPercent", "VAT %"], ["servicePercent", "Service charge %"], ["holdMinutes", "Minutes a room is held while a guest pays online"], ["manualHoldHours", "Hours a room is held for cash or transfer"], ["depositPercent", "Percent to pay online when booking"], ["cancellationHours", "Free cancellation until this many hours before check-in"], ["loyaltyPointsPer100", "Loyalty points for every ETB 100 spent"], ["pricesIncludeTax", "Prices already include service charge and VAT", "check"], ["confirmed", "The hotel has confirmed these rules", "check"]]} />;
  else if (tab === "bank") body = <Bank v={s.bank} />;
  else if (tab === "about") body = <About v={s.about} />;
  else if (tab === "features") body = <Settings k="features" v={s.features} note="Switch off what the hotel does not offer. It disappears from the website at once." fields={[["restaurant", "Restaurant page", "check"], ["events", "Events and meetings", "check"], ["experiences", "Experience requests", "check"], ["airportPickup", "Airport pickup requests", "check"], ["loyalty", "Loyalty points", "check"], ["corporate", "Corporate accounts", "check"], ["usd", "Show approximate US dollar prices", "check"], ["newsletter", "Newsletter sign-up", "check"], ["aiInsights", "Insights", "check"]]} />;
  else if (tab === "messages") { const saved = await sql`select key, channel, locale, subject, body, is_reviewed from notification_templates`; body = <Templates defaults={templates} saved={saved as any} />; }
  else { const [runs, out, errs, [db]] = await Promise.all([sql`select * from job_runs order by id desc limit 8`, sql`select channel, recipient, subject, status, error, created_at from outbound_messages order by created_at desc limit 20`, sql`select * from error_events order by id desc limit 15`, sql`select pg_size_pretty(pg_database_size(current_database())) as size, (select count(*) from reservations)::int as bookings`]);
    const ch = channelStatus(), soc = platformStatus(), on = (b: boolean, t = "Connected", f = "Not connected") => <Status v={b ? "ready" : "off"} label={b ? t : f} />;
    const conn: [string, boolean, string][] = [...Object.values(providers).map((p: any): [string, boolean, string] => [METHODS[p.id] ?? p.id, p.configured(), p.id === "sandbox" ? "Pretend payments for trying the system. Must be off in production." : "Online payment"]), ...Object.entries(ch).map(([k, v]): [string, boolean, string] => [words(k), !!v, "Guest messages"]), ["Facebook", soc.facebook.auto, soc.facebook.note], ["Instagram", soc.instagram.auto, soc.instagram.note], ["Written insights", summaryReady(), "Optional summary by Claude"], ["Cloud file storage", !!process.env.SUPABASE_URL, "Uploads go to this server's disk until it is connected"]];
    body = <><div className="grid gap-8 xl:grid-cols-2"><Panel title="Connections" flush><table className="t"><tbody>{conn.map(([a, b, c]) => <tr key={a}><td className="font-medium">{a}<div className="text-sm font-normal text-ink-soft">{c}</div></td><td className="text-right">{on(b)}</td></tr>)}</tbody></table></Panel>
      <Panel title="Background jobs" actions={<Act to="/jobs/all" ok="All jobs ran">Run all now</Act>}><p className="mb-4 leading-6 text-ink-soft">These run by themselves once the site is hosted: {Object.keys(JOBS).map((j) => words(j.replace(/-/g, " ")).toLowerCase()).join(", ")}.</p>{runs.length ? <ul className="space-y-1.5">{runs.map((r) => <li key={r.id} className="flex justify-between"><span>{words(r.job)}</span><span className="text-ink-soft">{fmtDateTime(r.started_at)}{!r.finished_at && ", not finished"}</span></li>)}</ul> : <p>They have not run yet.</p>}<p className="mt-5 text-sm text-ink-soft">Database {db.size}, {db.bookings} reservations</p></Panel></div>
      <Panel title="Latest messages" flush><Table n={out.length} empty="No messages sent yet." head={["When", "To", "Subject", "Status"]}>{out.map((m, i) => <tr key={i}><td className="whitespace-nowrap">{fmtDateTime(m.created_at)}</td><td>{m.recipient}<div className="text-sm text-ink-soft">{m.channel}</div></td><td>{m.subject}</td><td><Status v={m.status} />{m.error && <div className="text-sm text-ink-soft">{m.error}</div>}</td></tr>)}</Table></Panel>
      <Panel title="Errors" flush><Table n={errs.length} empty="No errors recorded." head={["When", "Where", "Message"]}>{errs.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{fmtDateTime(e.at)}</td><td>{e.scope}</td><td>{e.message}</td></tr>)}</Table></Panel></>; }
  return <Page title="Settings"><Tabs items={TABS.map(([k, l]) => [`/admin/settings?tab=${k}`, l])} on={`/admin/settings?tab=${tab}`} />{body}</Page>;
}
