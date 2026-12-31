import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { loc } from "@/lib/i18n/page";
import { href, pickText, tr, type Dict } from "@/lib/i18n";
import { currentUser, rateLimit } from "@/server/auth";
import { clientIp } from "@/server/endpoint";
import { openBooking } from "@/server/access";
import { folio } from "@/server/frontdesk";
import { availableMethods, settle } from "@/server/payments";
import { getSettings } from "@/server/settings";
import { sql } from "@/server/db";
import { headers } from "next/headers";
import { D, fmtMoney } from "@/lib/money";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/dates";
import { PageHead } from "@/components/site/bits";
import { Ask, Checking, PayNow, Review, Transfer } from "@/components/site/booking-view";

type P = { params: Promise<{ locale: string; ref: string }>; searchParams: Promise<{ key?: string; tx?: string }> };
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Booking", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params, searchParams }: P) {
  const { l, t } = await loc(params), { ref } = await params, { key, tx } = await searchParams, u = await currentUser();
  await rateLimit(`page booking ${clientIp(await headers())}`, 120, 60);
  const id = await openBooking(ref, typeof key === "string" ? key : undefined, u);
  if (!id) notFound();
  // Coming back from the payment page proves nothing. It only prompts a question to the provider.
  if (typeof tx === "string" && (await sql`select 1 from payments where tx_ref = ${tx} and reservation_id = ${id} and status = 'pending'`).length) await settle(tx, "return").catch(() => {});
  const [f, s, methods, [r], requests, [rev]] = await Promise.all([folio(id), getSettings(), availableMethods(), sql`select * from reservations where id = ${id}`, sql`select id, kind, details, status, response, created_at from guest_requests where reservation_id = ${id} order by created_at desc`, sql`select id from reviews where reservation_id = ${id}`]);
  const [ty] = await sql`select t.name from reservation_rooms rr join room_types t on t.id = rr.room_type_id where rr.reservation_id = ${id} limit 1`, [inv] = await sql`select id, number from invoices where reservation_id = ${id} order by issued_at desc limit 1`;
  const q = key ? `?key=${encodeURIComponent(key)}` : "", manual = ["cash", "bank_transfer", "cbe_birr", "card_terminal"].includes(r.payment_method), st = r.status as string, waiting = st === "pending" && manual;
  const open = ["pending", "confirmed", "checked_in"].includes(st), due = D(f.balance.balance).gt(0) && open, checking = f.payments.some((p) => p.tx_ref === tx && p.status === "pending"), sent = f.payments.find((p) => p.status === "pending" && p.payer_reference);
  const lead = tr(t.booking.lead[(waiting ? "pending_manual" : st) as keyof Dict["booking"]["lead"]], { time: r.hold_expires_at ? fmtTime(r.hold_expires_at) : "" });
  const kinds = st === "checked_in" ? ["room_service", "housekeeping", "late_checkout", "change", "other"] : ["change", "early_checkin", "late_checkout", "airport_pickup", "cancel", "other"], transfer = ["bank_transfer", "cbe_birr"].includes(r.payment_method);
  return <><PageHead title={t.booking.status[(waiting ? "pending_manual" : st) as keyof Dict["booking"]["status"]]} intro={lead}><p className="mt-6 text-ivory/85">{t.booking.reference} <strong className="display ml-2 text-3xl tracking-wide text-gold-light">{r.ref}</strong></p></PageHead>
    <div className="wrap grid gap-14 py-16 lg:grid-cols-[1.5fr_1fr]"><div className="space-y-14">
      {checking && <Checking text={t.booking.checking} />}
      <section><h2 className="text-3xl text-forest-900">{pickText(ty?.name, l)}</h2>
        <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">{[[t.search.checkIn, `${fmtDate(r.check_in, { weekday: "short", day: "numeric", month: "short", year: "numeric" }, l)}, ${s.hotel.checkInTime}`], [t.search.checkOut, `${fmtDate(r.check_out, { weekday: "short", day: "numeric", month: "short", year: "numeric" }, l)}, ${s.hotel.checkOutTime}`], [t.search.guests, `${r.adults + r.children}`], [t.search.rooms, String(f.rooms.length)], [t.book.fullName, f.reservation.full_name], [t.book.eta, r.eta]].filter((x) => x[1]).map(([a, b]) => <div key={a}><dt className="text-sm text-ink-soft">{a}</dt><dd className="mt-0.5 font-medium">{b}</dd></div>)}</dl></section>
      <section className="tabular-nums"><h2 className="text-2xl">{t.book.summary}</h2><dl className="mt-4">{([[t.book.subtotal, r.subtotal], D(r.discount).gt(0) && [t.book.discount, "-" + r.discount], [t.book.service, r.service_charge], [t.book.tax, r.tax], ...f.charges.filter((c) => !c.voided_at).map((c) => [c.description, c.total])].filter(Boolean) as [string, string][]).map(([a, b], i) => <div key={i} className="flex justify-between gap-6 border-b border-sand-200 py-2.5"><dt>{a}</dt><dd>{fmtMoney(b, "ETB", 2)}</dd></div>)}
        {[[t.book.total, f.balance.due], [t.booking.paid, f.balance.paid], [t.booking.balance, f.balance.balance]].map(([a, b]) => <div key={a} className="flex justify-between py-2.5 text-lg font-semibold"><dt>{a}</dt><dd>{fmtMoney(b, "ETB", 2)}</dd></div>)}</dl></section>
      <section><h2 className="text-2xl">{t.booking.documents}</h2><ul className="mt-3 flex flex-wrap gap-x-7 gap-y-2">{["confirmed", "checked_in", "checked_out"].includes(st) && <li><a className="link py-1" href={`/print/confirmation/${r.ref}${q}`} target="_blank" rel="noopener">{t.booking.confirmation}</a></li>}{inv && <li><a className="link py-1" href={`/print/invoice/${r.ref}${q}`} target="_blank" rel="noopener">{t.booking.invoice} {inv.number}</a></li>}{f.payments.filter((p) => p.status === "succeeded").map((p) => <li key={p.id}><a className="link py-1" href={`/print/receipt/${r.ref}${q}${q ? "&" : "?"}p=${p.id}`} target="_blank" rel="noopener">{t.booking.receipt}, {fmtMoney(p.amount, p.currency, 2)}</a></li>)}</ul>{!["confirmed", "checked_in", "checked_out"].includes(st) && !f.payments.some((p) => p.status === "succeeded") && <p className="text-ink-soft">{t.booking.noPayments}</p>}</section>
      {requests.length > 0 && <section><h2 className="text-2xl">{t.booking.requests}</h2><ul className="mt-3">{requests.map((x) => <li key={x.id} className="border-b border-sand-200 py-4"><div className="flex justify-between gap-4"><span className="font-medium">{t.booking.kinds[x.kind as keyof Dict["booking"]["kinds"]]}</span><span className="text-sm">{t.booking.requestStatus[x.status as keyof Dict["booking"]["requestStatus"]]}, {fmtDateTime(x.created_at)}</span></div>{x.details && <p className="mt-1 text-ink-soft">{x.details}</p>}{x.response && <p className="mt-2 border-l-2 border-gold pl-4">{x.response}</p>}</li>)}</ul></section>}
    </div>
    <aside className="space-y-10">
      {due && !checking && <section className="border-t-4 border-gold bg-paper p-7">{sent ? <p>{t.booking.waiting}</p> : <>
        {transfer && <div><h2 className="text-2xl">{t.booking.transferTitle}</h2><p className="mt-3 leading-7">{tr(t.booking.transferText, { amount: f.balance.balance, ref: r.ref })}</p><ul className="mt-3 space-y-2">{r.payment_method === "bank_transfer" ? s.bank.accounts.map((a) => <li key={a.number} className="border border-sand-300 bg-white px-4 py-3"><span className="block text-sm text-ink-soft">{a.bank}</span><strong className="tabular-nums">{a.number}</strong><span className="block text-sm">{a.name}</span></li>) : <li className="border border-sand-300 bg-white px-4 py-3">CBE Birr <strong>{s.bank.cbeBirrShortCode}</strong></li>}</ul><Transfer ref_={r.ref} k={key} method={r.payment_method} amount={f.balance.balance} t={t} /></div>}
        {methods.some((m) => m.online) && <div className={transfer ? "mt-8 border-t border-sand-300 pt-7" : ""}><PayNow ref_={r.ref} k={key} methods={methods.filter((m) => m.online).map((m) => m.id)} t={t} /></div>}</>}</section>}
      {open && <section className="bg-paper p-7"><h2 className="mb-4 text-2xl">{t.booking.ask}</h2><Ask ref_={r.ref} k={key} kinds={s.features.airportPickup ? kinds : kinds.filter((k) => k !== "airport_pickup")} t={t} /></section>}
      {st === "checked_out" && <section className="bg-paper p-7"><h2 className="mb-4 text-2xl">{t.booking.review}</h2>{rev ? <p>{t.booking.reviewThanks}</p> : <Review ref_={r.ref} k={key} t={t} />}</section>}
      {key && <p className="text-sm leading-6 text-ink-soft">{t.booking.keepLink}</p>}<a href={href(l, "/contact")} className="link inline-block">{t.contact.title}</a>
    </aside></div></>;
}
