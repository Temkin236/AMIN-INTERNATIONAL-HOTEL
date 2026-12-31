import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText } from "@/lib/i18n";
import * as Q from "@/server/public";
import { PageHead } from "@/components/site/bits";
import Image from "next/image";
import { RegionMap } from "@/components/site/region-map";
import { uvOf } from "@/lib/geo";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/discover", t.discover.title, t.home.discoverText); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), ds = await Q.destinations();
  const spots = ds.filter((d) => d.lat && d.slug !== "south-omo-museum" && d.slug !== "landscapes").map((d) => ({ slug: d.slug, name: pickText(d.title, l), summary: pickText(d.summary, l), href: href(l, `/discover/${d.slug}`), uv: uvOf(Number(d.lat), Number(d.lng)) }));
  return <><PageHead title={t.discover.title} intro={t.home.discoverText} still="lower-omo-valley" tall />
    <RegionMap spots={spots} title={t.discover.mapTitle} hint={t.discover.intro} cta={t.discover.explore} />
    <section className="wrap py-20"><h2 className="text-4xl text-forest-900">{t.discover.all}</h2><ul className="mt-10 grid gap-x-8 gap-y-14 md:grid-cols-2 lg:grid-cols-3">{ds.map((d) => <li key={d.id} className="rise group relative"><div className="photo relative aspect-[4/3] bg-forest-900"><Image src={d.media?.path ?? `/terrain/stills/${d.slug}.webp`} alt={d.media ? pickText(d.media.alt, l) : ""} fill sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" className="object-cover" /></div><h3 className="mt-4 text-2xl"><Link href={href(l, `/discover/${d.slug}`)} className="after:absolute after:inset-0 hover:text-terra">{pickText(d.title, l)}</Link></h3><p className="mt-1.5 leading-7 text-ink-soft">{pickText(d.summary, l)}</p></li>)}</ul><p className="mt-12 text-sm text-ink-soft"><Link className="link" href={href(l, "/credits")}>{t.gallery.credits}</Link></p></section></>;
}
