import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText, tr } from "@/lib/i18n";
import { publicRooms } from "@/server/public";
import { getSettings } from "@/server/settings";
import { PageHead, Paragraphs, Photo } from "@/components/site/bits";
import { Icon, Price, RoomPicture, Sample } from "@/components/site/room";
import { RoomTour } from "@/components/site/room-tour";
import { roomDesign } from "@/lib/room-design";
import { today } from "@/lib/dates";
import { BookingBar } from "@/components/site/booking-bar";
type P = { params: Promise<{ locale: string; slug: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params), { slug } = await params, r = (await publicRooms()).find((x) => x.slug === slug); return r ? { ...meta(l, `/rooms/${slug}`, pickText(r.name, l), pickText(r.summary, l) || t.home.roomsText), robots: r.is_sample ? { index: false } : undefined } : {}; }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), { slug } = await params, [rooms, s] = await Promise.all([publicRooms(), getSettings()]), r = rooms.find((x) => x.slug === slug);
  if (!r) notFound();
  const design = r.images.length ? null : roomDesign(r.beds, r.size_sqm);
  return <><PageHead title={pickText(r.name, l)} intro={pickText(r.summary, l)}>{r.is_sample && <Sample t={t} className="mt-5 self-start" />}</PageHead>
    <div className="wrap relative -mt-8"><BookingBar l={l} t={t} day={today()} className="shadow-xl" /></div>
    {design && <div className="bg-forest-900 text-ivory"><div className="wrap pb-14 pt-16"><RoomTour rooms={[{ design, name: pickText(r.name, l) }]} t={t.tour} priority /></div></div>}
    <div className="wrap grid gap-14 py-20 lg:grid-cols-[1.7fr_1fr]">
      <div>{!design && <RoomPicture r={r} l={l} t={t} ratio="aspect-[3/2]" sizes="(min-width:1024px) 60vw, 100vw" priority />}{r.images.length > 1 && <div className="mt-4 grid grid-cols-2 gap-4">{r.images.slice(1).map((m) => <Photo key={m.id} m={m} l={l} t={t} sizes="30vw" />)}</div>}
        <div className={design ? "" : "mt-10"}><Paragraphs text={pickText(r.description, l)} className="text-lg" /></div></div>
      <aside><Price r={r} t={t} /><p className="mt-2 text-sm text-ink-soft">{s.billing.pricesIncludeTax ? t.rooms.taxIncluded : t.rooms.taxNote}</p>
        <ul className="mt-6 border-t border-sand-300">{[tr(t.rooms.sleeps, { n: r.max_occupancy }), r.beds, r.size_sqm && tr(t.rooms.size, { n: Number(r.size_sqm) })].filter(Boolean).map((x) => <li key={x as string} className="border-b border-sand-300 py-3">{x}</li>)}</ul>
        {r.amenities.length > 0 && <><h2 className="mt-9 text-2xl">{t.rooms.amenities}</h2><ul className="mt-3 grid gap-3">{r.amenities.map((a) => <li key={a.key} className="flex items-center gap-3"><Icon name={a.icon} className="text-gold-dark" />{pickText(a.name, l)}</li>)}</ul></>}
        <Link href={href(l, `/book?room=${r.slug}`)} className="btn btn-forest mt-9 w-full">{t.rooms.check}</Link></aside>
    </div></>;
}
