import Image from "next/image";
import Link from "next/link";
import * as I from "lucide-react";
import { href, pickText, tr, type Dict, type Locale } from "@/lib/i18n";
import { fmtMoney } from "@/lib/money";
import type { PublicRoom } from "@/server/public";
import { Photo } from "./bits";
import { designPicture, roomDesign } from "@/lib/room-design";
import { RoomArt } from "./house";

const icons: Record<string, I.LucideIcon> = { wifi: I.Wifi, "shower-head": I.ShowerHead, tv: I.Tv, "lamp-desk": I.LampDesk, sun: I.Sun, "bug-off": I.BugOff, coffee: I.Coffee, lock: I.Lock, refrigerator: I.Refrigerator, bath: I.Bath, utensils: I.Utensils, car: I.Car, plane: I.Plane, shield: I.ShieldCheck, clock: I.Clock, users: I.Users, trees: I.Trees, presentation: I.Presentation, shirt: I.Shirt, "bed-double": I.BedDouble, landmark: I.Landmark, building: I.Building2, sparkles: I.Sparkles };
export const Icon = ({ name, ...p }: { name: string } & I.LucideProps) => { const C = icons[name] ?? I.Check; return <C strokeWidth={1.5} size={20} aria-hidden {...p} />; };
export const Sample = ({ t, className = "" }: { t: Dict; className?: string }) => <span className={`inline-block bg-terra-dark px-2.5 py-1 text-xs font-semibold text-white ${className}`}>{t.rooms.sample}</span>;

export function RoomPicture({ r, l, t, ratio = "aspect-[4/3]", sizes = "(min-width:768px) 50vw, 100vw", priority }: { r: PublicRoom; l: Locale; t: Dict; ratio?: string; sizes?: string; priority?: boolean }) {
  if (r.images[0]) return <Photo m={r.images[0]} l={l} t={t} sizes={sizes} ratio={ratio} priority={priority} />;
  // No stand-in photograph: only the hotel's real room may appear as one. Until then, a 3D design or a line drawing that says what it is.
  const d = roomDesign(r.beds, r.size_sqm), tag = <p className="absolute inset-x-0 bottom-0 bg-linear-to-t from-forest-950/90 to-transparent px-5 pb-3 pt-12 text-xs font-medium leading-5 text-ivory">{t.rooms.design}</p>;
  if (d) return <div className={`photo relative isolate overflow-hidden bg-forest-900 ${ratio}`}><Image src={designPicture(d, "night")} alt="" fill sizes={sizes} quality={75} priority={priority} className="object-cover" /><Image src={designPicture(d, "day")} alt="" fill sizes={sizes} quality={75} loading="lazy" className="object-cover opacity-0 duration-700 group-hover:opacity-100" style={{ transitionProperty: "opacity, transform" }} />{tag}</div>;
  const k = [...r.slug].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return <div className={`photo relative isolate overflow-hidden bg-forest-900 text-ivory ${ratio}`}><RoomArt beds={r.beds ?? ""} tone={k % 4} /><p className="absolute inset-x-0 bottom-0 bg-linear-to-t from-forest-950 to-transparent px-5 pb-3 pt-10 text-xs leading-5 text-ivory/90">{t.rooms.noPhoto}</p></div>;
}
export const Price = ({ r, t }: { r: Pick<PublicRoom, "base_price" | "sale_price">; t: Dict }) => <p className="leading-tight"><span className="display text-2xl text-forest-900">{fmtMoney(r.sale_price ?? r.base_price)}</span>{r.sale_price && <s className="ml-2 text-ink-soft" aria-label={`${t.rooms.standardWas} ${fmtMoney(r.base_price)}`}>{fmtMoney(r.base_price)}</s>}<span className="ml-1.5 text-sm text-ink-soft">{t.rooms.perNight}</span></p>;
export function RoomCard({ r, l, t }: { r: PublicRoom; l: Locale; t: Dict }) {
  const to = href(l, `/rooms/${r.slug}`);
  return <article className="group lift relative">
    <div className="relative"><RoomPicture r={r} l={l} t={t} />{r.is_sample && <Sample t={t} className="absolute left-0 top-5" />}</div>
    <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h3 className="text-2xl"><Link href={to} className="after:absolute after:inset-0 hover:text-terra">{pickText(r.name, l)}</Link></h3><Price r={r} t={t} /></div>
    <p className="mt-2 leading-7 text-ink-soft">{pickText(r.summary, l)}</p>
    <p className="mt-2 text-sm">{[tr(t.rooms.sleeps, { n: r.max_occupancy }), r.beds, r.size_sqm && tr(t.rooms.size, { n: Number(r.size_sqm) })].filter(Boolean).join(", ")}</p>
  </article>;
}
