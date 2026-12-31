import Link from "next/link";
import Image from "next/image";
import { getSettings } from "@/server/settings";
import { socials } from "@/server/public";
import { href, type Dict, type Locale } from "@/lib/i18n";
import { Contours } from "./bits";
import { Newsletter } from "./forms";

export async function Footer({ l, t }: { l: Locale; t: Dict }) {
  const [s, so] = await Promise.all([getSettings(), socials()]);
  const cols: [string, [string, string][]][] = [
    [t.footer.stay, [["/rooms", t.nav.rooms], ["/offers", t.nav.offers], ["/restaurant", t.nav.restaurant], ["/facilities", t.nav.facilities], ["/booking/find", t.nav.find]]],
    [t.footer.visit, [["/discover", t.nav.experiences], ["/gallery", t.nav.gallery], ["/about", t.nav.about], ["/contact", t.nav.contact]]],
    [t.footer.legal, [["/terms", t.footer.terms], ["/privacy", t.footer.privacy], ["/credits", t.footer.credits]]]];
  return <footer className="no-print relative isolate overflow-hidden bg-forest-950 text-ivory/85">
    <Contours className="-z-10 opacity-15" />
    {s.features.newsletter && <section className="border-b border-ivory/15"><div className="wrap grid gap-8 py-14 md:grid-cols-2 md:items-end"><div><h2 className="text-3xl text-ivory md:text-4xl">{t.home.newsTitle}</h2><p className="mt-3 max-w-md leading-7">{t.home.newsText}</p></div><Newsletter l={l} t={t} /></div></section>}
    <div className="wrap grid gap-12 py-16 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <div><Image src="/brand/logo-stacked-ivory.svg" alt="Amin International Hotel, Jinka, Ethiopia" width={330} height={176} unoptimized className="h-32 w-auto" />
        <address className="mt-7 text-sm not-italic leading-7">{s.hotel.address}{s.hotel.phone && <><br /><a href={`tel:${s.hotel.phone.replace(/[^\d+]/g, "")}`} className="link">{s.hotel.phone}</a></>}{s.hotel.email && <><br /><a href={`mailto:${s.hotel.email}`} className="link">{s.hotel.email}</a></>}</address></div>
      {cols.map(([h, xs]) => <nav key={h} aria-label={h}><h3 className="text-lg text-gold-light">{h}</h3><ul className="mt-3 text-[.95rem]">{xs.map(([p, n]) => <li key={p}><Link href={href(l, p)} className="block py-1.5 hover:text-gold-light">{n}</Link></li>)}</ul></nav>)}
    </div>
    <div className="wrap flex flex-wrap justify-between gap-4 border-t border-ivory/15 py-6 text-sm"><p>© {new Date().getFullYear()} {s.hotel.name}. {t.footer.rights}</p>{so.length > 0 && <ul className="flex gap-5">{so.map((x) => <li key={x.platform}><a href={x.url} rel="noopener" target="_blank" className="link capitalize">{x.platform}</a></li>)}</ul>}</div>
  </footer>;
}
