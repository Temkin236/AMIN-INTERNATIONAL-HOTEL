import { notFound } from "next/navigation";
import Image from "next/image";
import QR from "qrcode";
import { can, currentUser } from "@/server/auth";
import { openBooking } from "@/server/access";
import { folio } from "@/server/frontdesk";
import { getSettings } from "@/server/settings";
import { sql } from "@/server/db";
import { D, fmtMoney } from "@/lib/money";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { PrintButton } from "../../print-button";
export const dynamic = "force-dynamic";
const M: Record<string, string> = { chapa: "Chapa", telebirr: "telebirr", cbe_birr: "CBE Birr", bank_transfer: "Bank transfer", cash: "Cash", card_terminal: "Card terminal", sandbox: "Test payment, no money moved" };
const Row = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => <tr className={strong ? "border-t-2 border-ink text-lg font-semibold" : "border-b border-sand-300"}><td className="py-2.5 pr-6">{a}</td><td className="py-2.5 text-right tabular-nums">{b}</td></tr>;
export default async function Page({ params, searchParams }: { params: Promise<{ doc: string; ref: string }>; searchParams: Promise<{ key?: string; p?: string }> }) {
  const { doc, ref } = await params, { key, p: pid } = await searchParams, u = await currentUser();
  let id = await openBooking(ref, key, u);
  if (!id && can(u, "reservations.view")) id = (await sql`select id from reservations where ref = ${ref.toUpperCase()}`)[0]?.id ?? null;
  if (!id || !["confirmation", "invoice", "receipt"].includes(doc)) notFound();
  const live = await folio(id), s = await getSettings(), r = live.reservation, etb = (x: string) => fmtMoney(x, "ETB", 2);
  const [inv] = doc === "invoice" ? await sql`select * from invoices where reservation_id = ${id} order by issued_at desc limit 1` : [];
  const pay = doc === "receipt" ? live.payments.find((x) => x.id === pid && x.status === "succeeded") : null;
  if ((doc === "invoice" && !inv) || (doc === "receipt" && !pay) || (doc === "confirmation" && !["confirmed", "checked_in", "checked_out"].includes(r.status))) notFound();
  // An issued invoice shows what was true on the day it was issued, not what the booking says now.
  const f: typeof live = inv ? { ...live, ...(inv.snapshot.reservation ? inv.snapshot : {}) } : live, x = f.reservation, hotel = inv?.snapshot?.hotel ?? s.hotel;
  const qr = doc === "confirmation" ? await QR.toDataURL(r.ref, { margin: 0, width: 220, color: { dark: "#0d2b22" } }) : null;
  return <div className="mx-auto max-w-[210mm] p-4 md:p-8 print:p-0"><div className="mb-4 flex justify-end"><PrintButton /></div>
    <article className="relative bg-white p-8 md:p-14 print:p-0"><header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-gold pb-7"><Image src="/brand/logo-forest.svg" alt={s.hotel.name} width={330} height={64} unoptimized className="h-14 w-auto" /><address className="text-right text-sm not-italic leading-6">{hotel.address}<br />{hotel.phone || "Phone to be confirmed"}<br />{hotel.email}{hotel.tin && <><br />TIN {hotel.tin}</>}</address></header>
      <div className="mt-8 flex flex-wrap justify-between gap-6"><div><h1 className="text-4xl text-forest-900">{doc === "confirmation" ? "Booking confirmation" : doc === "invoice" ? "Invoice" : "Receipt"}</h1><p className="mt-2 leading-7">{doc === "invoice" && <>Number <strong>{inv.number}</strong><br />Issued {fmtDate(inv.issued_at)}<br /></>}{pay && <>Number <strong>{pay.tx_ref}</strong><br />Paid {fmtDateTime(pay.paid_at)}, {fmtDate(pay.paid_at, { year: "numeric" })}<br /></>}Booking <strong>{x.ref}</strong></p></div>{qr && <img src={qr} alt={`QR code of booking reference ${r.ref}`} className="size-28" />}</div>
      <section className="mt-8 grid grid-cols-2 gap-6 leading-7"><div><h2 className="font-sans text-sm font-semibold">Guest</h2><p>{x.full_name}{x.company && <><br />{x.company}{x.company_tin && `, TIN ${x.company_tin}`}</>}<br />{x.phone}<br />{x.email}</p></div><div><h2 className="font-sans text-sm font-semibold">Stay</h2><p>{fmtDate(x.check_in)} to {fmtDate(x.check_out)}<br />{x.nights} night{x.nights === 1 ? "" : "s"}, {f.rooms.length} room{f.rooms.length === 1 ? "" : "s"}<br />{[...new Set(f.rooms.map((y) => y.type))].join(", ")}{doc !== "confirmation" && f.rooms.length > 0 && `, room ${f.rooms.map((y) => y.number).join(", ")}`}</p></div></section>
      {pay ? <table className="mt-8 w-full"><tbody><Row a="Method" b={M[pay.method] ?? pay.method} />{pay.payer_reference && <Row a="Payer's reference" b={pay.payer_reference} />}{pay.currency !== "ETB" && <Row a={`Rate, ETB for one ${pay.currency}`} b={Number(pay.fx_rate).toString()} />}<Row a="Amount received" b={fmtMoney(pay.amount, pay.currency, 2)} strong />{D(pay.refunded_etb).gt(0) && <Row a="Refunded since" b={etb(pay.refunded_etb)} />}</tbody></table>
        : <table className="mt-8 w-full"><tbody><Row a={`Accommodation, ${x.nights} night${x.nights === 1 ? "" : "s"}`} b={etb(x.subtotal)} />{D(x.discount).gt(0) && <Row a="Discount" b={"−" + etb(x.discount)} />}<Row a="Service charge" b={etb(x.service_charge)} /><Row a="VAT" b={etb(x.tax)} />{f.charges.filter((c) => !c.voided_at).map((c) => <Row key={c.id} a={`${c.description}, with service charge and VAT`} b={etb(c.total)} />)}<Row a="Total" b={etb(f.balance.due)} strong /><Row a="Paid" b={etb(f.balance.paid)} /><Row a="Balance" b={etb(f.balance.balance)} /></tbody></table>}
      {doc === "confirmation" && <p className="mt-8 leading-7">Check-in opens at {s.hotel.checkInTime} and check-out is by {s.hotel.checkOutTime}. Please bring the lead guest's passport or ID.</p>}
      <footer className="mt-12 border-t border-sand-300 pt-5 text-sm leading-6 text-ink-soft">{doc !== "confirmation" && <p>This is a hotel accounting document. It does not replace a fiscal receipt from a registered sales machine.</p>}{s.demo.enabled && <p className="font-semibold text-terra-dark">Demonstration document. Not valid.</p>}<p className="mt-2 display text-base text-forest-900">Where Southern Ethiopia Welcomes the World</p></footer>
    </article></div>;
}
