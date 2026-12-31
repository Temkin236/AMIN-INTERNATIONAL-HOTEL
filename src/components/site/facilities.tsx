import Link from "next/link";
import type { Settings } from "@/server/settings";
import { href, type Dict, type Locale } from "@/lib/i18n";
import { Icon } from "./room";
/** The hotel's own list once staff enter one. Until then, what its public posts say, with a note saying so. */
export const Facilities = ({ s, l, t }: { s: Settings; l: Locale; t: Dict }) => { const own = s.about.facilities.length > 0, xs = own ? s.about.facilities : t.facilities.found.map(([icon, title, text]) => ({ icon, title, text }));
  return <><ul className={`grid gap-x-12 md:grid-cols-2 ${xs.length % 4 ? "lg:grid-cols-3" : "xl:grid-cols-4"}`}>{xs.map((f) => <li key={f.title} className="flex gap-5 border-t border-sand-300 py-6"><Icon name={f.icon} size={26} className="mt-1 shrink-0 text-gold-dark" /><div><h3 className="text-xl">{f.title}</h3>{f.text && <p className="mt-1 leading-7 text-ink-soft">{f.text}</p>}</div></li>)}</ul>
    {!own && <p className="measure mt-4 leading-7 text-ink-soft">{t.facilities.foundNote} <Link href={href(l, "/contact")} className="link inline-block py-1">{t.facilities.ask}</Link></p>}</>; };
/** What a public video tour shows inside the rooms. It steps aside once the hotel has entered its own room types. */
export const RoomsSeen = ({ t, className = "" }: { t: Dict; className?: string }) => <section aria-label={t.seen.title} className={`rise bg-forest-950 px-6 py-10 text-ivory md:px-12 md:py-14 ${className}`}><h2 className="text-3xl md:text-4xl">{t.seen.title}</h2>
  <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">{t.seen.items.map(([icon, x]) => <li key={icon}><Icon name={icon} size={30} strokeWidth={1.2} className="text-gold-light" /><p className="mt-3 max-w-48 leading-6">{x}</p></li>)}</ul>
  <p className="measure mt-9 border-t border-gold/30 pt-5 text-sm leading-6 text-ivory/80">{t.seen.note}</p></section>;
