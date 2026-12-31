import Link from "next/link";
import { loc } from "@/lib/i18n/page";
import { href, pickText, tr, type Dict, type Locale } from "@/lib/i18n";
import { currentUser } from "@/server/auth";
import { sql } from "@/server/db";
import { getSettings } from "@/server/settings";
import { fmtDate, today } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { PageHead } from "@/components/site/bits";
import { ChangePassword, Profile, SignIn, SignOut } from "@/components/site/account";
export const dynamic = "force-dynamic";
export const metadata = { title: "Account", robots: { index: false } };
const Stays = ({ xs, l, t, none }: { xs: any[]; l: Locale; t: Dict; none: string }) => xs.length ? <ul className="mt-4">{xs.map((r) => <li key={r.ref} className="group relative flex flex-wrap items-center justify-between gap-4 border-b border-sand-300 py-5"><div><Link href={href(l, `/booking/${r.ref}`)} className="display text-xl after:absolute after:inset-0 group-hover:text-terra">{pickText(r.name, l)}</Link><p className="text-ink-soft">{fmtDate(r.check_in, undefined, l)} – {fmtDate(r.check_out, undefined, l)}</p></div><div className="text-right"><p>{t.booking.status[r.status as keyof Dict["booking"]["status"]]}</p><p className="text-sm text-ink-soft">{r.ref}, {fmtMoney(r.due)}</p></div></li>)}</ul> : <p className="mt-4 text-ink-soft">{none}</p>;
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t } = await loc(params), u = await currentUser();
  if (!u || u.kind !== "guest") return <><PageHead title={t.account.title} /><div className="wrap grid gap-16 py-16 md:grid-cols-2"><section className="max-w-md">{u ? <><p>{u.name}</p><Link href="/admin" className="btn btn-forest my-5">Staff dashboard</Link><br /><SignOut l={l} t={t} /></> : <><h2 className="mb-6 text-3xl">{t.account.signIn}</h2><SignIn l={l} t={t} /></>}</section><section><h2 className="text-3xl">{t.account.noAccount}</h2><Link href={href(l, "/account/register")} className="btn btn-line mt-5">{t.account.register}</Link><h2 className="mt-12 text-3xl">{t.booking.findTitle}</h2><Link href={href(l, "/booking/find")} className="link mt-3 inline-block">{t.booking.find}</Link></section></div></>;
  const [stays, pays, [me], [pts], s] = await Promise.all([
    sql`select r.ref, r.status, r.check_in, r.check_out, b.due, (select t.name from reservation_rooms rr join room_types t on t.id = rr.room_type_id where rr.reservation_id = r.id limit 1) as name from reservations r join reservation_balances b on b.reservation_id = r.id where r.guest_id = ${u.guestId} order by r.check_in desc limit 60`,
    sql`select p.id, p.amount, p.currency, p.method, p.status, p.created_at, r.ref from payments p join reservations r on r.id = p.reservation_id where r.guest_id = ${u.guestId} order by p.created_at desc limit 40`,
    sql`select g.*, u.locale from guests g join users u on u.id = g.user_id where g.id = ${u.guestId}`, sql`select coalesce(sum(points),0)::int as n from loyalty_entries where guest_id = ${u.guestId}`, getSettings()]);
  const up = (r: any) => r.check_out >= today() && ["pending", "confirmed", "checked_in"].includes(r.status);
  return <><PageHead title={tr(t.account.hello, { name: me.full_name.split(" ")[0] })} intro={s.features.loyalty ? `${t.account.points}: ${pts.n}` : undefined} />
    <div className="wrap grid gap-16 py-16 lg:grid-cols-[1.3fr_1fr]"><div className="space-y-14"><section><h2 className="text-3xl">{t.account.upcoming}</h2><Stays xs={stays.filter(up).reverse()} l={l} t={t} none={t.account.noUpcoming} /><Link href={href(l, "/book")} className="btn btn-gold mt-6">{t.nav.book}</Link></section><section><h2 className="text-3xl">{t.account.past}</h2><Stays xs={stays.filter((r) => !up(r))} l={l} t={t} none={t.account.noPast} /></section>
      <section><h2 className="text-3xl">{t.account.paymentsTitle}</h2>{pays.length ? <ul className="mt-4 tabular-nums">{pays.map((p) => <li key={p.id} className="flex justify-between gap-4 border-b border-sand-300 py-3"><span>{fmtDate(p.created_at, undefined, l)}, {p.ref}<span className="block text-sm text-ink-soft">{t.book.methods[p.method as keyof Dict["book"]["methods"]][0]}</span></span><span className="text-right">{fmtMoney(p.amount, p.currency, 2)}<span className="block text-sm text-ink-soft">{({ succeeded: t.booking.paid, pending: t.booking.requestStatus.open, failed: t.booking.status.cancelled, cancelled: t.booking.status.cancelled } as Record<string, string>)[p.status]}</span></span></li>)}</ul> : <p className="mt-4 text-ink-soft">{t.booking.noPayments}</p>}</section></div>
      <div className="space-y-12"><section className="bg-paper p-7"><h2 className="mb-5 text-2xl">{t.account.profile}</h2><Profile l={l} t={t} me={{ full_name: me.full_name, phone: me.phone, nationality: me.nationality, preferences: me.preferences, marketing_opt_in: me.marketing_opt_in, locale: me.locale }} /></section><section className="bg-paper p-7"><h2 className="mb-5 text-2xl">{t.account.newPassword}</h2><ChangePassword l={l} t={t} /></section><SignOut l={l} t={t} /></div></div></>;
}
