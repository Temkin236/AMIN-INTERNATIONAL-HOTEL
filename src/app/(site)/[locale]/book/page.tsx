import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { pickText, tr } from "@/lib/i18n";
import { publicRooms } from "@/server/public";
import { fxRate, getSettings } from "@/server/settings";
import { availableMethods } from "@/server/payments";
import { currentUser } from "@/server/auth";
import { sql } from "@/server/db";
import { PageHead } from "@/components/site/bits";
import { Book } from "@/components/site/book";
type P = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/book", t.book.title, t.hero.text); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), [rooms, methods, s, usd, u] = await Promise.all([publicRooms(), availableMethods(), getSettings(), fxRate("USD"), currentUser()]);
  const [g] = u?.guestId ? await sql`select full_name as "fullName", coalesce(email::text,'') as email, coalesce(phone,'') as phone, coalesce(nationality,'') as nationality from guests where id = ${u.guestId}` : [];
  return <><PageHead title={t.book.title} />
    <Book l={l} t={t} methods={methods} usd={s.features.usd ? usd : null} billing={s.billing} who={g ? { ...(g as any) } : null} cards={rooms.map((r) => ({ slug: r.slug, summary: pickText(r.summary, l), facts: [tr(t.rooms.sleeps, { n: r.max_occupancy }), r.beds].filter(Boolean).join(", ") }))} /></>;
}
