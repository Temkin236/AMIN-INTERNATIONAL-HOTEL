import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, tr } from "@/lib/i18n";
import { getSettings } from "@/server/settings";
import { PageHead } from "@/components/site/bits";
import { ContactForm } from "@/components/site/forms";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/contact", t.contact.title, t.contact.text); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), s = await getSettings();
  return <><PageHead title={t.contact.title} intro={t.contact.text} still="jinka" />
    <div className="wrap grid gap-16 py-20 lg:grid-cols-[1.4fr_1fr]"><ContactForm t={t} />
      <div className="space-y-6 leading-7"><div><h2 className="text-2xl">{t.contact.address}</h2><p className="mt-1">{s.hotel.address}</p></div>
        {s.hotel.phone || s.hotel.email ? <>{s.hotel.phone && <div><h2 className="text-2xl">{t.contact.phone}</h2><a className="link" href={`tel:${s.hotel.phone.replace(/[^\d+]/g, "")}`}>{s.hotel.phone}</a></div>}{s.hotel.email && <div><h2 className="text-2xl">{t.contact.email}</h2><a className="link" href={`mailto:${s.hotel.email}`}>{s.hotel.email}</a></div>}</> : <p className="border-l-2 border-gold pl-4 text-ink-soft">{t.contact.pendingDetails}</p>}
        {s.hotel.confirmed && <p>{tr(t.contact.checkTimes, { in: s.hotel.checkInTime, out: s.hotel.checkOutTime })}</p>}<Link href={href(l, "/booking/find")} className="link inline-block">{t.nav.find}</Link></div></div></>;
}
