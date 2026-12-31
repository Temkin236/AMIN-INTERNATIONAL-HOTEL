"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { addDays, fmtDate, nightsBetween, today, type Loc } from "@/lib/dates";
import { tr, type Dict } from "@/lib/i18n";

/** Two dates in one panel. Works with a mouse, a finger or the arrow keys. */
export function DateRange({ from, to, onChange, l, t, big }: { from: string; to: string; onChange: (a: string, b: string) => void; l: Loc; t: Dict; big?: boolean }) {
  const [open, setOpen] = useState(false), [half, setHalf] = useState<string | null>(null), [hover, setHover] = useState<string | null>(null), [month, setMonth] = useState(from.slice(0, 7)), box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) { setOpen(false); setHalf(null); } }; addEventListener("pointerdown", f); addEventListener("keydown", f); return () => { removeEventListener("pointerdown", f); removeEventListener("keydown", f); }; }, [open]);
  const pick = (d: string) => { if (!half || d <= half) { setHalf(d); setHover(null); } else { onChange(half, d); setHalf(null); setOpen(false); } };
  const shift = (n: number) => { const x = new Date(month + "-01T00:00Z"); x.setUTCMonth(x.getUTCMonth() + n); setMonth(x.toISOString().slice(0, 7)); };
  const next = (() => { const x = new Date(month + "-01T00:00Z"); x.setUTCMonth(x.getUTCMonth() + 1); return x.toISOString().slice(0, 7); })();
  const a = half ?? from, b = half ? hover ?? half : to;
  const key = (e: React.KeyboardEvent, d: string) => { const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!n) return; e.preventDefault(); const g = addDays(d, n); if (g < today()) return; if (g.slice(0, 7) !== month && g.slice(0, 7) !== next) setMonth(g.slice(0, 7)); setTimeout(() => grid.current?.querySelector<HTMLElement>(`[data-d="${g}"]`)?.focus(), 0); };
  const Month = ({ m, className }: { m: string; className?: string }) => {
    const start = m + "-01", pad = (new Date(start + "T00:00Z").getUTCDay() + 6) % 7, n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
    return <div className={className}><p className="display mb-3 text-center text-lg">{fmtDate(start, { month: "long", year: "numeric" }, l)}</p><div className="grid grid-cols-7 text-center">
      {Array.from({ length: 7 }, (_, i) => <span key={i} aria-hidden className="pb-2 text-xs text-ink-soft">{fmtDate(addDays("2024-01-01", i), { weekday: "narrow" }, l)}</span>)}
      {Array.from({ length: pad }, (_, i) => <span key={"p" + i} />)}
      {Array.from({ length: n }, (_, i) => { const d = addDays(start, i), off = d < today(), end = d === a || d === b, mid = d > a && d < b;
        return <button type="button" key={d} data-d={d} disabled={off} onClick={() => pick(d)} onPointerEnter={() => half && d > half && setHover(d)} onFocus={() => half && d > half && setHover(d)} onKeyDown={(e) => key(e, d)} aria-pressed={end} aria-label={fmtDate(d, { weekday: "long", day: "numeric", month: "long" }, l)}
          className={clsx("h-11 text-[.95rem] tabular-nums transition-colors", off ? "text-ink/30" : end ? "bg-forest-900 text-ivory" : mid ? "bg-forest-100" : "hover:bg-sand-200")}>{i + 1}</button>; })}
    </div></div>;
  };
  const Cell = ({ label, d }: { label: string; d: string }) => <button type="button" onClick={() => { setMonth(from.slice(0, 7)); setOpen(!open); }} aria-haspopup="dialog" aria-expanded={open} className={clsx("min-w-0 flex-1 px-5 text-left hover:bg-sand-200/50", big ? "py-4" : "py-3")}>
    <span className="block text-sm text-ink-soft">{label}</span><span className={clsx("display block truncate text-forest-900", big ? "mt-0.5 text-xl" : "text-lg")}>{fmtDate(d, { weekday: "short", day: "numeric", month: "short" }, l)}</span></button>;
  const nights = nightsBetween(a, b);
  return <div ref={box} className="relative flex divide-x divide-sand-300">
    <Cell label={t.search.checkIn} d={half ?? from} /><Cell label={t.search.checkOut} d={half ? b === half ? addDays(half, 1) : b : to} />
    {open && <div role="dialog" aria-label={`${t.search.checkIn}, ${t.search.checkOut}`} className="absolute left-0 top-full z-30 mt-2 w-[min(43rem,calc(100vw-2.5rem))] bg-paper p-5 text-ink shadow-2xl md:p-7">
      <div className="mb-1 flex justify-between"><button type="button" onClick={() => shift(-1)} disabled={month <= today().slice(0, 7)} aria-label="Previous month" className="grid size-10 place-items-center disabled:opacity-25"><ChevronLeft size={20} /></button><button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid size-10 place-items-center"><ChevronRight size={20} /></button></div>
      <div ref={grid} className="-mt-10 grid gap-10 md:grid-cols-2"><Month m={month} /><Month m={next} className="hidden md:block" /></div>
      <p className="mt-4 border-t border-sand-300 pt-4 text-sm text-ink-soft" aria-live="polite">{fmtDate(a, { day: "numeric", month: "long" }, l)}{nights > 0 && <> – {fmtDate(b, { day: "numeric", month: "long" }, l)}, {nights === 1 ? t.book.oneNight : tr(t.book.nights, { n: nights })}</>}</p>
    </div>}
  </div>;
}
