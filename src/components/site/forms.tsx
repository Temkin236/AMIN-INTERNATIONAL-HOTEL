"use client";
import { useState } from "react";
import { ApiForm, F, Submit } from "@/components/ui/form";
import type { Dict } from "@/lib/i18n";
import { today } from "@/lib/dates";

export const Newsletter = ({ l, t }: { l: string; t: Dict }) => <ApiForm to="/newsletter" build={(d) => ({ ...d, locale: l })} success={t.home.subscribed} reset className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" label={t.home.newsTitle}>
  <F name="email" type="email" label={t.home.emailLabel} autoComplete="email" dark /><Submit className="btn-gold self-start sm:mt-7">{t.home.subscribe}</Submit>
</ApiForm>;
function Done({ text, children }: { text: string; children: (done: () => void) => React.ReactNode }) {
  const [ok, set] = useState(false);
  return ok ? <p role="status" className="border-l-2 border-gold bg-forest-100 px-6 py-8 text-xl text-forest-900 display">{text}</p> : children(() => set(true));
}
const Who = ({ t }: { t: Dict }) => <><F name="name" label={t.contact.name} autoComplete="name" /><F name="email" type="email" label={t.contact.email} autoComplete="email" /><F name="phone" type="tel" label={t.contact.phone} autoComplete="tel" /></>;
export const ContactForm = ({ t, subject }: { t: Dict; subject?: string }) => <Done text={t.contact.sent}>{(done) => <ApiForm to="/inquiries" onDone={done} className="grid gap-5 sm:grid-cols-2" label={t.contact.title}>
  <Who t={t} /><F name="subject" label={t.contact.subject} defaultValue={subject} /><F name="message" type="area" label={t.contact.message} className="sm:col-span-2" rows={6} />
  <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" /><div className="sm:col-span-2"><Submit wait={t.book.working}>{t.contact.send}</Submit></div>
</ApiForm>}</Done>;
export const EventForm = ({ t }: { t: Dict }) => <Done text={t.facilities.sent}>{(done) => <ApiForm to="/event-requests" onDone={done} className="grid gap-5 sm:grid-cols-2" label={t.facilities.eventsTitle}>
  <F name="title" label={t.facilities.eventName} className="sm:col-span-2" /><F name="date" type="date" label={t.facilities.date} min={today()} /><F name="attendees" type="number" min={1} label={t.facilities.attendees} /><Who t={t} />
  <F name="needs" type="area" label={t.facilities.needs} className="sm:col-span-2" /><div className="sm:col-span-2"><Submit wait={t.book.working}>{t.facilities.send}</Submit></div>
</ApiForm>}</Done>;
export const ExperienceForm = ({ t, destinationId }: { t: Dict; destinationId: string }) => <Done text={t.discover.sent}>{(done) => <ApiForm to="/experience-requests" build={(d) => ({ ...d, destinationId })} onDone={done} className="grid gap-5 sm:grid-cols-2" label={t.discover.ask}>
  <Who t={t} /><div className="grid grid-cols-2 gap-4"><F name="wantedOn" type="date" label={t.discover.date} min={today()} /><F name="party" type="number" min={1} defaultValue={2} label={t.discover.people} /></div>
  <F name="message" type="area" label={t.contact.message} className="sm:col-span-2" /><div className="sm:col-span-2"><Submit wait={t.book.working}>{t.discover.send}</Submit></div>
</ApiForm>}</Done>;
