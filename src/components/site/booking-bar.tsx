"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import clsx from "clsx";
import { DateRange } from "./dates";
import { addDays, today, type Loc } from "@/lib/dates";
import { href, tr, type Dict } from "@/lib/i18n";

export type Search = { checkIn: string; checkOut: string; adults: number; children: number; rooms: number; promo: string };
export const blankSearch = (day = today()): Search => ({ checkIn: addDays(day, 1), checkOut: addDays(day, 3), adults: 2, children: 0, rooms: 1, promo: "" });
export const party = (s: Pick<Search, "adults" | "children" | "rooms">, t: Dict) => { const g = s.adults + s.children; return `${tr(g === 1 ? t.search.guestOne : t.search.guestMany, { n: g })}, ${tr(s.rooms === 1 ? t.search.roomOne : t.search.roomMany, { n: s.rooms })}`; };
export const toQuery = (s: Search) => new URLSearchParams(Object.entries(s).filter(([, v]) => v !== "").map(([k, v]) => [k, String(v)])).toString();

/** `day` is the date the page was rendered. A stored page can be a day old, so the dates move on once it opens. */
export function BookingBar({ l, t, value, day, onSearch, className }: { l: Loc; t: Dict; value?: Search; day?: string; onSearch?: (s: Search) => void; className?: string }) {
  const [s, set] = useState<Search>(value ?? blankSearch(day)), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), router = useRouter();
  useEffect(() => { if (!value && day && day !== today()) set(blankSearch()); }, [value, day]);
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); }; addEventListener("pointerdown", f); addEventListener("keydown", f); return () => { removeEventListener("pointerdown", f); removeEventListener("keydown", f); }; }, [open]);
  const step = (k: "adults" | "children" | "rooms", d: number) => set((x) => { const lim = { adults: [1, 20], children: [0, 12], rooms: [1, 8] }[k], n = { ...x, [k]: Math.min(lim[1], Math.max(lim[0], x[k] + d)) }; if (n.adults < n.rooms) n[k === "rooms" ? "adults" : "rooms"] = k === "rooms" ? n.rooms : n.adults; return n; });
  return <form onSubmit={(e) => { e.preventDefault(); setOpen(false); onSearch ? onSearch(s) : router.push(href(l, "/book") + "?" + toQuery(s)); }} className={clsx("grid divide-y divide-sand-300 bg-paper text-ink lg:grid-cols-[1.5fr_1.15fr_.85fr_auto] lg:divide-x lg:divide-y-0", className)} role="search" aria-label={t.search.submit}>
    <DateRange from={s.checkIn} to={s.checkOut} onChange={(checkIn, checkOut) => set({ ...s, checkIn, checkOut })} l={l} t={t} big />
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" className="h-full w-full px-5 py-4 text-left hover:bg-sand-200/50"><span className="block text-sm text-ink-soft">{t.search.guestsRooms}</span><span className="display mt-0.5 block truncate text-xl text-forest-900">{party(s, t)}</span></button>
      {open && <div role="dialog" aria-label={t.search.guests} className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-2.5rem)] bg-paper px-6 py-3 shadow-2xl">{(["adults", "children", "rooms"] as const).map((k) => <div key={k} className="flex items-center justify-between border-b border-sand-200 py-3 last:border-0"><span>{t.search[k]}</span><span className="flex items-center gap-1">
        <button type="button" onClick={() => step(k, -1)} aria-label={`${t.search.less}: ${t.search[k]}`} className="grid size-11 place-items-center border border-sand-300 hover:border-forest-700"><Minus size={16} /></button><span aria-live="polite" className="w-9 text-center tabular-nums">{s[k]}</span><button type="button" onClick={() => step(k, 1)} aria-label={`${t.search.more}: ${t.search[k]}`} className="grid size-11 place-items-center border border-sand-300 hover:border-forest-700"><Plus size={16} /></button></span></div>)}</div>}
    </div>
    <label className="block px-5 py-4"><span className="block text-sm text-ink-soft">{t.search.promo}</span><input value={s.promo} onChange={(e) => set({ ...s, promo: e.target.value.toUpperCase() })} maxLength={40} placeholder={t.search.optional} className="display mt-0.5 w-full bg-transparent text-xl text-forest-900 outline-none placeholder:text-ink/35" /></label>
    <button className="btn btn-gold min-h-16 !px-8 lg:min-h-full">{t.search.submit}</button>
  </form>;
}
