import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href } from "@/lib/i18n";
import * as Q from "@/server/public";
import { Blank, PageHead, Photo } from "@/components/site/bits";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/gallery", t.gallery.title, t.gallery.regionNote); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), pics = await Q.media(), own = pics.filter((m) => m.origin === "hotel"), region = pics.filter((m) => m.origin === "regional");
  const Grid = ({ xs }: { xs: Q.Media[] }) => <div className="mt-8 gap-6 md:columns-2 lg:columns-3">{xs.map((m) => <div key={m.id} className="rise mb-8 break-inside-avoid"><Photo m={m} l={l} t={t} sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" ratio={m.width && m.height && m.height > m.width ? "aspect-[4/5]" : "aspect-[3/2]"} /></div>)}</div>;
  return <><PageHead title={t.gallery.title} still="omo-river" />
    <section className="wrap pt-20"><h2 className="text-4xl text-forest-900">{t.gallery.hotel}</h2>{own.length ? <Grid xs={own} /> : <div className="mt-8"><Blank title={t.gallery.hotelNone} text={t.gallery.hotelNoneText} /></div>}</section>
    {region.length > 0 && <section className="wrap py-20"><h2 className="text-4xl text-forest-900">{t.gallery.region}</h2><p className="mt-3 text-ink-soft">{t.gallery.regionNote} <Link href={href(l, "/credits")} className="link">{t.gallery.credits}</Link></p><Grid xs={region} /></section>}</>;
}
