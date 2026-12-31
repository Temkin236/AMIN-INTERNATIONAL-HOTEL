import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText, tr } from "@/lib/i18n";
import * as Q from "@/server/public";
import { Blank, Contours, PageHead, Paragraphs, Photo } from "@/components/site/bits";
import { fmtDate } from "@/lib/dates";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/offers", t.offers.title, t.home.newsText); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), xs = await Q.offers();
  return <><PageHead title={t.offers.title} /><div className="wrap py-20">{xs.length ? <ul className="grid gap-14">{xs.map((o) => <li key={o.id} className="grid gap-8 border-t border-sand-300 pt-10 lg:grid-cols-[1fr_1.4fr]">{o.media ? <Photo m={o.media} l={l} t={t} sizes="(min-width:1024px) 40vw, 100vw" /> : <div className="relative min-h-52 bg-forest-800"><Contours className="opacity-50" /></div>}<div><h2 className="text-3xl text-forest-900">{pickText(o.title, l)}</h2><div className="mt-4"><Paragraphs text={pickText(o.body, l)} /></div>{o.ends_on && <p className="mt-4 text-ink-soft">{tr(t.offers.until, { date: fmtDate(o.ends_on, undefined, l) })}</p>}{o.code && <p className="mt-4">{t.offers.code} <strong className="ml-1 border border-dashed border-gold-dark px-3 py-1 tracking-wide">{o.code}</strong></p>}<Link href={href(l, "/book") + (o.code ? `?promo=${o.code}` : "")} className="btn btn-forest mt-7">{t.offers.book}</Link></div></li>)}</ul> : <Blank title={t.offers.none} text={t.offers.noneText} />}</div></>;
}
