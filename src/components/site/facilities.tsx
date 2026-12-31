import Link from "next/link";
import type { Settings } from "@/server/settings";
import { href, type Dict, type Locale } from "@/lib/i18n";
import { Icon } from "./room";
/** The hotel's own list once staff enter one. Until then, what its public posts say, with a note saying so. */
export const Facilities = ({ s, l, t }: { s: Settings; l: Locale; t: Dict }) => { const own = s.about.facilities.length > 0, xs = own ? s.about.facilities : t.facilities.found.map(([icon, title, text]) => ({ icon, title, text }));
  return <><ul className={`grid gap-x-12 md:grid-cols-2 ${xs.length % 4 ? "lg:grid-cols-3" : "xl:grid-cols-4"}`}>{xs.map((f) => <li key={f.title} className="flex gap-5 border-t border-sand-300 py-6"><Icon name={f.icon} size={26} className="mt-1 shrink-0 text-gold-dark" /><div><h3 className="text-xl">{f.title}</h3>{f.text && <p className="mt-1 leading-7 text-ink-soft">{f.text}</p>}</div></li>)}</ul>
    {!own && <p className="measure mt-4 leading-7 text-ink-soft">{t.facilities.foundNote} <Link href={href(l, "/contact")} className="link inline-block py-1">{t.facilities.ask}</Link></p>}</>; };
