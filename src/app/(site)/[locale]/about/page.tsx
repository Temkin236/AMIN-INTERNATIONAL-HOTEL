import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href } from "@/lib/i18n";
import { HotelTurn } from "@/components/site/hotel-turn";
import { getSettings } from "@/server/settings";
import { PageHead, Paragraphs } from "@/components/site/bits";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/about", t.about.title, t.about.jinkaText); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), s = await getSettings();
  return <><PageHead title={t.about.title} intro={t.home.introTitle} still="landscapes" />
    <div className="bg-forest-950 text-ivory"><HotelTurn t={t.house} className="mx-auto w-full max-w-2xl px-5 pt-10" /></div>
    <div className="wrap grid gap-16 py-20 lg:grid-cols-[1.4fr_1fr]"><section>{s.about.confirmed && s.about.story ? <Paragraphs text={s.about.story} className="text-lg" /> : <><h2 className="text-3xl text-forest-900">{t.about.openedTitle}</h2><Paragraphs text={t.about.openedText} className="mt-4 text-lg" /></>}</section>
      <section><h2 className="text-3xl text-forest-900">{t.about.jinkaTitle}</h2><p className="measure mt-4 leading-8">{t.about.jinkaText}</p><Link href={href(l, "/discover/jinka")} className="link mt-5 inline-block py-1">{t.discover.explore}</Link></section></div></>;
}
