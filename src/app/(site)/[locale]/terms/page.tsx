import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { getSettings } from "@/server/settings";
import { PageHead } from "@/components/site/bits";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/terms", t.footer.terms, t.hero.text); }
export default async function Page({ params }: P) {
  const { t } = await loc(params), s = await getSettings(), b = s.billing;
  const rows: [string, string][] = [["Confirming a booking", `A booking is confirmed only when the payment has been verified, or when reception approves it. An unpaid online booking is held for ${b.holdMinutes} minutes.`], ["Prices", b.pricesIncludeTax ? "Prices include service charge and VAT." : `Prices are in Ethiopian birr. A service charge of ${b.servicePercent}% and VAT of ${b.vatPercent}% are added and shown before you pay.`], ["Changes and cancellation", `Ask for a change or cancellation from your booking page. The proposed notice period is ${b.cancellationHours} hours before arrival; the hotel has still to confirm its refund rules.`], ["Arrival and departure", `Check-in from ${s.hotel.checkInTime}, check-out by ${s.hotel.checkOutTime}. The lead guest shows a passport or ID on arrival.`]];
  return <><PageHead title={t.footer.terms} /><div className="wrap py-16"><p className="measure mb-10 border-l-2 border-terra pl-4 leading-7 text-terra-dark">Draft wording. The hotel and its legal adviser must review this page before launch. The English text is the only version until then.</p><div lang="en">{b && rows.map(([h, x]) => <section key={h} className="measure mb-8"><h2 className="text-2xl">{h}</h2><p className="mt-2 leading-8">{x}</p></section>)}</div></div></>;
}
