import { loc, meta } from "@/lib/i18n/page";
import { PageHead } from "@/components/site/bits";
import { FindForm } from "@/components/site/booking-view";
type P = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: P) { const { l, t } = await loc(params); return { ...meta(l, "/booking/find", t.booking.findTitle, t.booking.findText), robots: { index: false } }; }
export default async function Page({ params }: P) { const { t } = await loc(params); return <><PageHead title={t.booking.findTitle} intro={t.booking.findText} /><div className="wrap py-16"><FindForm t={t} /></div></>; }
