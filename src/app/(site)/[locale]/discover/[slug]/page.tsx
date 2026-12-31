import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText, tr } from "@/lib/i18n";
import { destinations, experiences } from "@/server/public";
import { getSettings } from "@/server/settings";
import { fmtMoney } from "@/lib/money";
import { uvOf } from "@/lib/geo";
import { PageHead, Paragraphs, Photo } from "@/components/site/bits";
import { RegionMap } from "@/components/site/region-map";
import { ExperienceForm } from "@/components/site/forms";
type P = { params: Promise<{ locale: string; slug: string }> };
export const revalidate = 60;
const stills = ["jinka", "lower-omo-valley", "mago-national-park", "omo-river", "south-omo-museum", "local-markets", "landscapes"];
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l } = await loc(params), { slug } = await params, d = (await destinations()).find((x) => x.slug === slug); return d ? meta(l, `/discover/${slug}`, pickText(d.title, l), pickText(d.summary, l), stills.includes(slug) ? `/terrain/stills/${slug}.webp` : undefined) : {}; }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), { slug } = await params, ds = await destinations(), d = ds.find((x) => x.slug === slug);
  if (!d) notFound();
  const [ex, s] = await Promise.all([experiences(d.id), getSettings()]);
  const spots = ds.filter((x) => x.lat && (x.id === d.id || !["south-omo-museum", "landscapes"].includes(x.slug)) && !(d.slug === "south-omo-museum" && x.slug === "jinka")).map((x) => ({ slug: x.slug, name: pickText(x.title, l), summary: pickText(x.summary, l), href: href(l, `/discover/${x.slug}`), uv: uvOf(Number(x.lat), Number(x.lng)) }));
  return <><PageHead title={pickText(d.title, l)} intro={pickText(d.summary, l)} still={stills.includes(slug) ? slug : "region"} tall />
    <div className="wrap grid gap-14 py-20 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
      <article><div className="text-lg"><Paragraphs text={pickText(d.body, l)} /></div>
        {d.media && <Photo m={d.media} l={l} t={t} sizes="(min-width:1024px) 60vw, 100vw" ratio="aspect-[3/2]" className="mt-10" />}
        {pickText(d.responsible, l) && <section className="mt-12 border-l-2 border-terra pl-6"><h2 className="text-2xl text-terra-dark">{t.discover.responsible}</h2><p className="measure mt-2 leading-8">{pickText(d.responsible, l)}</p></section>}</article>
      <aside className="space-y-10"><section><h2 className="text-2xl text-forest-900">{t.discover.travel}</h2><p className="mt-3 leading-8">{pickText(d.travel, l)}</p></section>
        <section><h2 className="text-2xl text-forest-900">{t.discover.todo}</h2><ul className="mt-3">{pickText(d.activities, l).split("\n").filter(Boolean).map((a) => <li key={a} className="border-b border-sand-300 py-3">{a}</li>)}</ul></section>
        {d.sources.length > 0 && <section className="text-sm"><h2 className="font-sans font-semibold">{t.discover.sources}</h2><ul className="mt-1">{d.sources.map((u) => <li key={u}><a href={u} className="link" rel="noopener" target="_blank">{new URL(u).hostname.replace("www.", "") + decodeURI(new URL(u).pathname)}</a></li>)}</ul></section>}</aside>
    </div>
    <RegionMap spots={spots} start={d.slug} title={t.discover.mapTitle} hint={t.discover.intro} cta={t.discover.explore} />
    {s.features.experiences && <section className="bg-paper py-20"><div className="wrap grid gap-12 lg:grid-cols-[1fr_1.4fr]"><div><h2 className="text-4xl text-forest-900">{t.discover.ask}</h2><p className="measure mt-4 leading-8">{t.discover.askText}</p>{ex.length > 0 && <><h3 className="mt-8 text-2xl">{t.discover.experiences}</h3><ul>{ex.map((e) => <li key={e.id} className="border-b border-sand-300 py-4"><h4 className="text-lg font-medium">{pickText(e.title, l)}</h4><p className="leading-7">{pickText(e.description, l)}</p><p className="text-sm text-ink-soft">{tr(t.discover.operator, { name: e.operator })}{e.price && `, ${fmtMoney(e.price)}`}</p></li>)}</ul></>}</div><ExperienceForm t={t} destinationId={d.id} /></div></section>}
    <nav aria-label={t.discover.all} className="wrap flex flex-wrap gap-x-7 gap-y-2 py-12">{ds.filter((x) => x.id !== d.id).map((x) => <Link key={x.id} href={href(l, `/discover/${x.slug}`)} className="link py-1">{pickText(x.title, l)}</Link>)}</nav></>;
}
