import { notFound } from "next/navigation";
import { sql } from "@/server/db";
import { providers } from "@/server/payments";
import { fmtMoney } from "@/lib/money";
import { Outcome } from "./outcome";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ tx: string }> }) {
  if (!providers.sandbox.configured()) notFound();
  const { tx } = await params, [p] = await sql`select p.amount, p.currency, p.status, r.ref from payments p join reservations r on r.id = p.reservation_id where p.tx_ref = ${tx} and p.method = 'sandbox'`;
  if (!p) notFound();
  return <main className="grid min-h-svh place-items-center bg-sand-200 p-5"><div className="w-full max-w-md border-t-8 border-terra bg-white p-8"><h1 className="text-3xl">Test payment page</h1><p className="mt-3 leading-7 text-ink-soft">This stands in for Chapa or telebirr. No card, phone or bank is contacted and no money moves.</p><p className="display mt-7 text-4xl">{fmtMoney(p.amount, p.currency, 2)}</p><p className="mt-1 text-ink-soft">Booking {p.ref}</p><Outcome tx={tx} done={p.status !== "pending"} booking={p.ref} /></div></main>;
}
