import type { Metadata } from "next";
import Link from "next/link";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText } from "@/lib/i18n";
import * as Q from "@/server/public";
import { Contours, PageHead, Photo } from "@/components/site/bits";
import { HotelTurn } from "@/components/site/hotel-turn";
import { RoomTour } from "@/components/site/room-tour";
import { roomDesign } from "@/lib/room-design";
import { hotelPhotos } from "@/content/links";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/gallery", t.gallery.title, t.gallery.regionNote); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), [pics, rooms] = await Promise.all([Q.media(), Q.publicRooms()]), tour = rooms.flatMap((r) => { const design = roomDesign(r.beds, r.size_sqm); return design && !r.images.length ? [{ design, name: pickText(r.name, l), href: href(l, `/rooms/${r.slug}`) }] : []; }).reverse(), own = pics.filter((m) => m.origin === "hotel"), region = pics.filter((m) => m.origin === "regional");
  const Grid = ({ xs }: { xs: Q.Media[] }) => <div className="mt-8 gap-6 md:columns-2 lg:columns-3">{xs.map((m) => <div key={m.id} className="rise mb-8 break-inside-avoid"><Photo m={m} l={l} t={t} sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" ratio={m.width && m.height && m.height > m.width ? "aspect-[4/5]" : "aspect-[3/2]"} /></div>)}</div>;
  return <><PageHead title={t.gallery.title} still="omo-river" />
    <section className="wrap pt-20"><h2 className="text-4xl text-forest-900">{t.gallery.hotel}</h2>{own.length ? <Grid xs={own} /> : <div className="rise relative isolate mt-8 grid items-end gap-10 overflow-hidden bg-forest-950 px-6 pt-12 text-ivory md:grid-cols-2 md:px-14"><Contours className="-z-10" />
      <div className="pb-4 md:self-center md:py-14"><h3 className="text-3xl md:text-4xl">{t.gallery.hotelNone}</h3><p className="mt-4 leading-7 text-ivory/85">{t.gallery.hotelNoneText}</p><div className="mt-7 flex flex-wrap gap-3"><a href={hotelPhotos.maps} target="_blank" rel="noopener" className="btn btn-gold">{t.house.photos}</a><a href={hotelPhotos.opening} target="_blank" rel="noopener" className="btn btn-line">{t.house.opening}</a></div></div>
      <HotelTurn t={t.house} className="mx-auto w-full max-w-lg" /></div>}</section>
    {tour.length > 0 && <section className="mt-20 bg-forest-900 py-20 text-ivory"><div className="wrap"><h2 className="mb-6 text-4xl">{t.tour.gallery}</h2><RoomTour rooms={tour} t={t.tour} /></div></section>}
    {region.length > 0 && <section className="wrap py-20"><h2 className="text-4xl text-forest-900">{t.gallery.region}</h2><p className="mt-3 text-ink-soft">{t.gallery.regionNote} <Link href={href(l, "/credits")} className="link">{t.gallery.credits}</Link></p><Grid xs={region} /></section>}</>;
}
