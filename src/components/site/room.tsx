import Link from "next/link";
import * as I from "lucide-react";
import { href, pickText, tr, type Dict, type Locale } from "@/lib/i18n";
import { fmtMoney } from "@/lib/money";
import type { PublicRoom } from "@/server/public";
import { Photo } from "./bits";

const icons: Record<string, I.LucideIcon> = { wifi: I.Wifi, "shower-head": I.ShowerHead, tv: I.Tv, "lamp-desk": I.LampDesk, sun: I.Sun, "bug-off": I.BugOff, coffee: I.Coffee, lock: I.Lock, refrigerator: I.Refrigerator, bath: I.Bath, utensils: I.Utensils, car: I.Car, plane: I.Plane, shield: I.ShieldCheck, clock: I.Clock, users: I.Users, trees: I.Trees, presentation: I.Presentation, shirt: I.Shirt, "bed-double": I.BedDouble, landmark: I.Landmark };
export const Icon = ({ name, ...p }: { name: string } & I.LucideProps) => { const C = icons[name] ?? I.Check; return <C strokeWidth={1.5} size={20} aria-hidden {...p} />; };
export const Sample = ({ t, className = "" }: { t: Dict; className?: string }) => <span className={`inline-block bg-terra-dark px-2.5 py-1 text-xs font-semibold text-white ${className}`}>{t.rooms.sample}</span>;

export function RoomPicture({ r, l, t, ratio = "aspect-[4/3]", sizes = "(min-width:768px) 50vw, 100vw", priority }: { r: PublicRoom; l: Locale; t: Dict; ratio?: string; sizes?: string; priority?: boolean }) {
  if (r.images[0]) return <Photo m={r.images[0]} l={l} t={t} sizes={sizes} ratio={ratio} priority={priority} />;
  // No stand-in picture: the hotel's real room is the only thing that may appear here.
  const k = [...r.slug].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), tone = ["bg-forest-800", "bg-terra-dark", "bg-forest-700", "bg-[#5a4a2a]"][k % 4];
  return <div className={`relative isolate grid place-items-center overflow-hidden px-8 text-center text-ivory/90 ${tone} ${ratio}`}><div aria-hidden className="absolute inset-0 -z-10 opacity-45" style={{ backgroundImage: "url(/terrain/contours.svg)", backgroundSize: `${190 + (k % 5) * 40}%`, backgroundPosition: `${(k >> 3) % 100}% ${(k >> 7) % 100}%` }} /><p className="max-w-60 text-sm leading-6">{t.rooms.noPhoto}</p></div>;
}
export const Price = ({ r, t }: { r: Pick<PublicRoom, "base_price" | "sale_price">; t: Dict }) => <p className="leading-tight"><span className="display text-2xl text-forest-900">{fmtMoney(r.sale_price ?? r.base_price)}</span>{r.sale_price && <s className="ml-2 text-ink-soft" aria-label={`${t.rooms.standardWas} ${fmtMoney(r.base_price)}`}>{fmtMoney(r.base_price)}</s>}<span className="ml-1.5 text-sm text-ink-soft">{t.rooms.perNight}</span></p>;
export function RoomCard({ r, l, t }: { r: PublicRoom; l: Locale; t: Dict }) {
  const to = href(l, `/rooms/${r.slug}`);
  return <article className="group relative">
    <div className="relative"><RoomPicture r={r} l={l} t={t} />{r.is_sample && <Sample t={t} className="absolute left-0 top-5" />}</div>
    <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h3 className="text-2xl"><Link href={to} className="after:absolute after:inset-0 hover:text-terra">{pickText(r.name, l)}</Link></h3><Price r={r} t={t} /></div>
    <p className="mt-2 leading-7 text-ink-soft">{pickText(r.summary, l)}</p>
    <p className="mt-2 text-sm">{[tr(t.rooms.sleeps, { n: r.max_occupancy }), r.beds, r.size_sqm && tr(t.rooms.size, { n: Number(r.size_sqm) })].filter(Boolean).join(", ")}</p>
  </article>;
}
