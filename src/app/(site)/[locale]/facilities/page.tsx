import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { getSettings } from "@/server/settings";
import * as Q from "@/server/public";
import { PageHead } from "@/components/site/bits";
import { Facilities } from "@/components/site/facilities";
import { EventForm } from "@/components/site/forms";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/facilities", t.facilities.title, t.facilities.eventsText); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), [s, spaces] = await Promise.all([getSettings(), Q.eventSpaces()]);
  return <><PageHead title={t.facilities.title} />
    <section className="wrap py-20"><Facilities s={s} l={l} t={t} /></section>
    {s.features.events && <section id="events" className="bg-paper py-20"><div className="wrap grid gap-12 lg:grid-cols-[1fr_1.3fr]"><div><h2 className="text-4xl text-forest-900">{t.facilities.eventsTitle}</h2><p className="measure mt-4 leading-8">{t.facilities.eventsText}</p>{spaces.length > 0 && <ul className="mt-8">{spaces.map((x) => <li key={x.id} className="border-t border-sand-300 py-4"><h3 className="text-xl">{x.name}</h3><p className="text-ink-soft">{x.capacity && `${x.capacity} ${t.facilities.attendees.toLowerCase()}. `}{x.description}</p></li>)}</ul>}</div><EventForm t={t} /></div></section>}</>;
}
