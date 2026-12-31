import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { href } from "@/lib/i18n";
import { getSettings } from "@/server/settings";
import * as Q from "@/server/public";
import { Blank, PageHead } from "@/components/site/bits";
import { RoomCard } from "@/components/site/room";
import { RoomsSeen } from "@/components/site/facilities";
import { today } from "@/lib/dates";
import { BookingBar } from "@/components/site/booking-bar";
type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/rooms", t.rooms.title, t.home.roomsText); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), rooms = await Q.publicRooms(), s = await getSettings();
  return <><PageHead title={t.rooms.title} intro={rooms.length ? t.home.roomsText : undefined} />
    <div className="wrap relative -mt-8"><BookingBar l={l} t={t} day={today()} className="shadow-xl" /></div>
    <div className="wrap py-20">{rooms.length ? <><div className="grid gap-x-8 gap-y-16 md:grid-cols-2">{rooms.map((r) => <div key={r.id} className="rise"><RoomCard r={r} l={l} t={t} /></div>)}</div>{rooms.some((r) => r.is_sample) && <RoomsSeen t={t} className="mt-20" />}<p className="mt-14 text-sm text-ink-soft">{s.billing.pricesIncludeTax ? t.rooms.taxIncluded : t.rooms.taxNote}</p></> : <Blank title={t.rooms.none} text={t.rooms.noneText} action={t.facilities.ask} href={href(l, "/contact")} />}</div></>;
}
