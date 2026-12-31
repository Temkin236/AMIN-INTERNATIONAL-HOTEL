import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Star } from "lucide-react";
import { loc, meta } from "@/lib/i18n/page";
import { href, pickText, tr } from "@/lib/i18n";
import { getSettings } from "@/server/settings";
import { destinations, media, offers, publicRooms, publishedReviews } from "@/server/public";
import { fmtDate, today } from "@/lib/dates";
import { Contours, Photo } from "@/components/site/bits";
import { TerrainHero } from "@/components/site/hero";
import { BookingBar } from "@/components/site/booking-bar";
import { RoomCard } from "@/components/site/room";
import { HotelTurn } from "@/components/site/hotel-turn";
import { RoomTour } from "@/components/site/room-tour";
import { roomDesign } from "@/lib/room-design";
import { hotelPhotos } from "@/content/links";
import { Facilities } from "@/components/site/facilities";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return { ...meta(l, "/", "Amin International Hotel, Jinka", t.hero.text), title: { absolute: "Amin International Hotel, Jinka, Southern Ethiopia" } }; }
export default async function Home({ params }: P) {
  const { l, t } = await loc(params);
  const [s, rooms, dests, deals, reviews, pics] = await Promise.all([getSettings(), publicRooms(), destinations(), offers(), publishedReviews(), media()]);
  const coffee = pics.find((m) => /coffee/i.test(m.title)), land = pics.filter((m) => m.origin === "regional" && m !== coffee);
  // A real photograph of the front takes over from the drawing as soon as the hotel adds one with "front" in its title.
  const tour = rooms.flatMap((r) => { const design = roomDesign(r.beds, r.size_sqm); return design && !r.images.length ? [{ design, name: pickText(r.name, l), href: href(l, `/rooms/${r.slug}`) }] : []; }).reverse();
  const front = pics.find((m) => m.origin === "hotel" && /\bfront\b/i.test(m.title));
  const ld = { "@context": "https://schema.org", "@type": "Hotel", name: s.hotel.name, url: process.env.APP_URL, address: { "@type": "PostalAddress", addressLocality: "Jinka", addressRegion: "South Ethiopia Regional State", addressCountry: "ET" }, ...(s.hotel.phone && { telephone: s.hotel.phone }), geo: { "@type": "GeoCoordinates", latitude: s.hotel.lat, longitude: s.hotel.lng }, ...(s.hotel.confirmed && { checkinTime: s.hotel.checkInTime, checkoutTime: s.hotel.checkOutTime }) };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <section className="relative isolate flex min-h-svh flex-col justify-end text-ivory">
      <TerrainHero />
      <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-forest-950 via-forest-950/30 to-forest-950/25" /><div aria-hidden className="absolute inset-y-0 left-0 -z-10 w-full bg-linear-to-r from-forest-950/75 to-transparent lg:w-3/4" />
      <div className="wrap pb-6 pt-32 md:pb-10">
        <h1 className="display text-[clamp(2.7rem,8.4vw,7.6rem)] uppercase leading-[.94] tracking-[.015em]"><span className="block">Amin</span><span className="block text-[.52em] leading-[1.15] tracking-[.05em]">International Hotel</span></h1>
        <p className="display mt-6 max-w-2xl text-[clamp(1.25rem,2.4vw,1.9rem)] leading-snug text-gold-light">{t.hero.title}</p>
        <p className="mt-3 max-w-xl leading-7 text-ivory/90 md:text-lg md:leading-8">{t.hero.text}</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href={href(l, "/book")} className="btn btn-gold">{t.hero.book}</Link><Link href={href(l, "/rooms")} className="btn btn-line">{t.hero.explore}</Link></div>
        <BookingBar l={l} t={t} day={today()} className="mt-9 md:mt-12" />
        <p className="mt-4 text-xs text-ivory/65">{t.hero.credit}</p>
      </div>
    </section>

    <section className="wrap grid gap-10 py-20 md:py-32 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
      <h2 className="rise text-[clamp(2rem,4.4vw,3.6rem)] leading-[1.1] text-forest-900">{t.home.introTitle}</h2>
      <div className="rise lg:pt-3"><p className="measure text-lg leading-8">{t.home.introText}</p><Link href={href(l, "/about")} className="link mt-6 inline-block py-1 font-medium">{t.about.title}</Link></div>
    </section>

    <section className="rise relative isolate overflow-hidden bg-forest-950 text-ivory">
      <Image src="/terrain/stills/landscapes.webp" alt="" fill sizes="100vw" className="-z-20 object-cover opacity-55" /><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-forest-950 via-forest-950/35 to-forest-950" />
      <div className="wrap grid items-end gap-x-16 lg:grid-cols-[1fr_1.05fr]">
        <div className="pb-4 pt-20 lg:self-center lg:py-28"><h2 className="text-[clamp(2.3rem,5vw,4.4rem)] leading-[1.06]">{t.house.title}</h2><p className="measure mt-6 text-lg leading-8 text-ivory/90">{t.house.text}</p>
          <div className="mt-8 flex flex-wrap gap-3"><a href={hotelPhotos.maps} target="_blank" rel="noopener" className="btn btn-gold">{t.house.photos}</a><a href={hotelPhotos.opening} target="_blank" rel="noopener" className="btn btn-line">{t.house.opening}</a></div></div>
        {front ? <Photo m={front} l={l} t={t} sizes="(min-width:1024px) 50vw, 100vw" ratio="aspect-[4/5]" className="my-12 lg:my-20" /> : <HotelTurn t={t.house} className="mx-auto mt-6 w-full max-w-[44rem] lg:pt-10" />}
      </div>
      <div className="border-t border-gold/35 bg-forest-950/80"><dl className="wrap grid grid-cols-2 lg:grid-cols-4">{t.house.facts.map(([n, x], i) => <div key={n} className={`flex flex-col-reverse justify-end py-8 pr-5 ${i % 2 ? "border-l border-gold/25 pl-5" : ""} ${i > 1 ? "border-t border-gold/25 lg:border-t-0" : ""} ${i === 2 ? "lg:border-l lg:pl-5" : ""}`}><dt className="mt-1 max-w-52 text-sm leading-6 text-ivory/80">{x}</dt><dd className="display text-3xl text-gold-light md:text-4xl">{n}</dd></div>)}</dl></div>
    </section>

    {tour.length > 0 && <section className="bg-forest-900 py-20 text-ivory md:py-28"><div className="wrap rise"><h2 className="text-[clamp(2.3rem,5vw,4.4rem)] leading-[1.06]">{t.tour.title}</h2><p className="measure mb-8 mt-4 text-lg leading-8 text-ivory/90">{t.tour.text}</p><RoomTour rooms={tour} t={t.tour} /></div></section>}

    <section className="bg-paper py-20 md:py-28"><div className="wrap">
      <div className="rise flex flex-wrap items-end justify-between gap-6"><div><h2 className="text-[clamp(2rem,4vw,3.2rem)] text-forest-900">{t.home.roomsTitle}</h2><p className="measure mt-3 leading-7 text-ink-soft">{t.home.roomsText}</p></div><Link href={href(l, "/rooms")} className="btn btn-line">{t.home.allRooms}</Link></div>
      {rooms.length ? <div className="mt-12 grid gap-x-8 gap-y-14 md:grid-cols-2">{rooms.slice(0, 4).map((r, i) => <div key={r.id} className={i % 2 ? "rise md:mt-20" : "rise"}><RoomCard r={r} l={l} t={t} /></div>)}</div>
        : <div className="mt-12 border-t border-sand-300 pt-8"><h3 className="text-2xl">{t.rooms.none}</h3><p className="measure mt-2 leading-7 text-ink-soft">{t.rooms.noneText}</p><Link href={href(l, "/contact")} className="link mt-4 inline-block">{t.facilities.ask}</Link></div>}
    </div></section>

    <section className="relative isolate overflow-hidden bg-forest-900 py-20 text-ivory md:py-28"><Contours className="-z-10" /><div className="wrap">
      <h2 className="rise text-[clamp(2rem,4vw,3.2rem)]">{t.home.whyTitle}</h2>
      <dl className="mt-12 grid gap-x-16 md:grid-cols-2">{t.home.why.map(([a, b]) => <div key={a} className="rise border-t border-gold/40 py-7"><dt className="display text-2xl text-gold-light">{a}</dt><dd className="measure mt-2 leading-7 text-ivory/85">{b}</dd></div>)}</dl>
    </div></section>

    <section className="wrap py-20 md:py-28"><h2 className="rise text-[clamp(2rem,4vw,3.2rem)] text-forest-900">{t.home.facilitiesTitle}</h2><div className="rise mt-8"><Facilities s={s} l={l} t={t} /></div></section>

    {s.features.restaurant && <section className="grid bg-paper lg:grid-cols-2">
      {coffee ? <Photo m={coffee} l={l} t={t} sizes="(min-width:1024px) 50vw, 100vw" ratio="aspect-[4/3] lg:aspect-auto lg:h-[42rem]" className="[&>figcaption]:px-5" /> : <div className="relative min-h-80 bg-terra-dark"><Contours className="opacity-60" /></div>}
      <div className="rise flex flex-col justify-center px-6 py-16 md:px-16 lg:py-24"><h2 className="text-[clamp(2rem,3.6vw,3rem)] leading-tight text-forest-900">{t.home.diningTitle}</h2><p className="measure mt-5 text-lg leading-8">{t.home.diningText}</p><div className="mt-8"><Link href={href(l, "/restaurant")} className="btn btn-forest">{t.home.diningCta}</Link></div></div>
    </section>}

    <section className="bg-forest-950 py-20 text-ivory md:py-28"><div className="wrap">
      <div className="rise max-w-2xl"><h2 className="text-[clamp(2rem,4vw,3.2rem)]">{t.home.discoverTitle}</h2><p className="mt-3 text-lg leading-8 text-ivory/85">{t.home.discoverText}</p></div>
      <ul className="mt-12 grid gap-3 md:grid-cols-6">{dests.slice(0, 5).map((d, i) => <li key={d.id} className={`rise ${i < 2 ? "md:col-span-3" : "md:col-span-2"}`}><Link href={href(l, `/discover/${d.slug}`)} className="photo group lift relative block aspect-[4/3] md:aspect-[16/11]"><Image src={`/terrain/stills/${d.slug}.webp`} alt="" fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover" /><span className="absolute inset-0 bg-linear-to-t from-forest-950/95 via-forest-950/25 to-transparent" /><span className="absolute inset-x-0 bottom-0 p-6"><span className="display block text-2xl">{pickText(d.title, l)}</span><span className="mt-1 block max-w-md text-[.95rem] leading-6 text-ivory/85">{pickText(d.summary, l)}</span></span></Link></li>)}</ul>
      <Link href={href(l, "/discover")} className="btn btn-gold mt-10">{t.home.discoverCta}</Link>
    </div></section>

    {land.length > 0 && <section className="wrap py-20 md:py-28"><div className="rise flex flex-wrap items-end justify-between gap-5"><h2 className="text-[clamp(2rem,4vw,3.2rem)] text-forest-900">{t.home.galleryTitle}</h2><Link href={href(l, "/gallery")} className="link py-1">{t.nav.gallery}</Link></div>
      <div className="mt-10 grid gap-6 md:grid-cols-2">{land.slice(0, 2).map((m) => <div key={m.id} className="rise"><Photo m={m} l={l} t={t} sizes="(min-width:768px) 50vw, 100vw" ratio="aspect-[3/2]" /></div>)}</div></section>}

    {deals.length > 0 && <section className="bg-sand-200 py-20"><div className="wrap grid gap-10 lg:grid-cols-[1fr_2fr]"><div><h2 className="text-[clamp(2rem,4vw,3rem)] text-forest-900">{t.home.offersTitle}</h2><Link href={href(l, "/offers")} className="link mt-4 inline-block py-1">{t.home.offersCta}</Link></div>
      <ul className="border-t border-sand-500/50">{deals.slice(0, 3).map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-5 border-b border-sand-500/50 py-7"><div className="max-w-xl"><h3 className="text-2xl">{pickText(o.title, l)}</h3><p className="mt-1 leading-7">{pickText(o.body, l)}</p>{o.ends_on && <p className="mt-1 text-sm">{tr(t.offers.until, { date: fmtDate(o.ends_on, undefined, l) })}</p>}</div><Link href={href(l, "/book") + (o.code ? `?promo=${o.code}` : "")} className="btn btn-forest">{t.offers.book}</Link></li>)}</ul></div></section>}

    {reviews.length > 0 && <section className="wrap py-20 md:py-28"><h2 className="text-[clamp(2rem,4vw,3.2rem)] text-forest-900">{t.home.reviewsTitle}</h2><p className="mt-2 text-ink-soft">{t.home.reviewsNote}</p><ul className="mt-10 grid gap-10 md:grid-cols-3">{reviews.map((r, i) => <li key={i} className="border-t border-sand-300 pt-6"><p className="flex gap-0.5 text-gold-dark" aria-label={`${r.rating} / 5`}>{Array.from({ length: r.rating }, (_, k) => <Star key={k} size={16} fill="currentColor" aria-hidden />)}</p><blockquote className="mt-3 text-lg leading-8">{r.body || r.title}</blockquote><p className="mt-3 text-sm text-ink-soft">{r.name}, {fmtDate(r.stayed, { month: "long", year: "numeric" }, l)}</p>{r.reply && <p className="mt-3 border-l-2 border-gold pl-4 text-sm leading-6">{r.reply}</p>}</li>)}</ul></section>}

    <section className="grid bg-paper lg:grid-cols-[1fr_1.2fr]">
      <div className="px-6 py-16 md:px-16 md:py-24"><h2 className="text-[clamp(2rem,4vw,3rem)] text-forest-900">{t.home.locationTitle}</h2><address className="mt-5 text-lg not-italic leading-8">{s.hotel.address}</address><p className="measure mt-4 leading-7 text-ink-soft">{t.about.jinkaText}</p>
        <div className="mt-8 flex flex-wrap gap-3"><a href={`https://www.google.com/maps/search/?api=1&query=${s.hotel.lat},${s.hotel.lng}`} target="_blank" rel="noopener" className="btn btn-forest">{t.home.directions}</a><Link href={href(l, "/contact")} className="btn btn-line">{t.contact.title}</Link></div></div>
      <div className="relative min-h-80"><Image src="/terrain/stills/jinka.webp" alt="" fill sizes="(min-width:1024px) 55vw, 100vw" className="object-cover" /></div>
    </section>
  </>;
}
