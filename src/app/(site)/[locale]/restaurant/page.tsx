import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { pickText } from "@/lib/i18n";
import * as Q from "@/server/public";
import { Blank, Contours, PageHead, Photo } from "@/components/site/bits";
import { Sample } from "@/components/site/room";
import { fmtMoney } from "@/lib/money";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/restaurant", t.restaurant.title, t.restaurant.intro); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), [menu, pics] = await Promise.all([Q.publicMenu(), Q.media()]), coffee = pics.filter((m) => /coffee/i.test(m.title));
  return <><PageHead title={t.restaurant.title} intro={t.restaurant.intro} />
    <section className="wrap py-20"><h2 className="text-4xl text-forest-900">{t.restaurant.menu}</h2>
      {menu.length ? <div className="mt-10 columns-1 gap-20 lg:columns-2">{menu.map((c) => <section key={c.id} className="mb-14 break-inside-avoid"><h3 className="text-2xl text-terra">{pickText(c.name, l)}</h3><ul className="mt-3">{c.items.map((i) => <li key={i.id} className="border-b border-sand-300 py-4"><div className="flex items-baseline justify-between gap-6"><h4 className="text-lg font-medium">{pickText(i.name, l)}{i.is_sample && <Sample t={t} className="ml-3 !py-0.5" />}</h4><p className="whitespace-nowrap tabular-nums">{fmtMoney(i.price)}</p></div><p className="mt-0.5 leading-7 text-ink-soft">{pickText(i.description, l)}{i.is_fasting && <span className="ml-2 text-forest-600">{t.restaurant.fasting}</span>}</p></li>)}</ul></section>)}</div> : <div className="mt-8"><Blank title={t.restaurant.none} text={t.restaurant.noneText} /></div>}</section>
    <section className="bg-forest-900 text-ivory"><div className="wrap grid items-center gap-12 py-20 lg:grid-cols-2"><div className="rise"><h2 className="text-4xl">{t.restaurant.coffee}</h2><p className="measure mt-5 text-lg leading-8 text-ivory/90">{t.restaurant.coffeeText}</p></div><div className="rise">{coffee[0] ? <Photo m={coffee[0]} l={l} t={t} sizes="(min-width:1024px) 50vw, 100vw" /> : <div className="relative aspect-[4/3] bg-terra-dark"><Contours className="opacity-60" /></div>}</div></div></section></>;
}
