"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Maximize, Moon, MoveHorizontal, Sun } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { designPicture, designTurn, type Design } from "@/lib/room-design";

export interface TourRoom { design: Design; name: string; href?: string }
type Look = ReturnType<typeof import("@/components/three/look").createLook>;

/** The still picture shows at once. The turning view loads when the room scrolls into sight, or on a tap where data is dear. */
export function RoomTour({ rooms, t, className, priority }: { rooms: TourRoom[]; t: Dict["tour"]; className?: string; priority?: boolean }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), look = useRef<Look | null>(null), [i, setI] = useState(0), [night, setNight] = useState(true), [state, setState] = useState<"still" | "loading" | "live" | "none">("still"), [moved, setMoved] = useState(false);
  const room = rooms[i], when = night ? "night" : "day", want = useRef({ url: "", design: "" });
  const start = async () => {
    if (look.current || state === "loading" || !canvas.current) return; setState("loading");
    try {
      const { createLook } = await import("@/components/three/look"); if (!canvas.current) return;
      const l = createLook(canvas.current, { still: matchMedia("(prefers-reduced-motion: reduce)").matches, onMove: () => setMoved(true) }); look.current = l;
      if (await l.show(want.current.url)) setState("live");
    } catch { look.current?.dispose(); look.current = null; setState("none"); }
  };
  useEffect(() => {
    const url = designTurn(room.design, when), fresh = want.current.design !== room.design; want.current = { url, design: room.design };
    if (look.current) look.current.show(url, fresh).then((ok) => ok && setState("live")).catch(() => setState("none"));
  }, [room.design, when]);
  useEffect(() => {
    const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }, slow = n.connection?.saveData || /2g|3g/.test(n.connection?.effectiveType ?? "") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); if (!slow) void start(); } }, { threshold: 0.35 }); io.observe(box.current!);
    return () => { io.disconnect(); look.current?.dispose(); look.current = null; };
  }, []); // eslint-disable-line
  const go = (x: number, y = 0) => { if (look.current) look.current.nudge(x, y); else void start(); };
  const key = (e: React.KeyboardEvent) => { const m = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key]; if (m) { e.preventDefault(); go(...m); } };
  const b = "grid size-11 place-items-center border border-ivory/35 bg-forest-950/70 text-ivory transition-colors hover:border-gold hover:text-gold-light";
  return <div className={className}>
    {rooms.length > 1 && <div role="group" aria-label={t.choose} className="mb-5 flex flex-wrap gap-x-7 gap-y-1">{rooms.map((r, k) => <button key={r.design + k} type="button" aria-pressed={k === i} onClick={() => setI(k)} className={clsx("display border-b-2 py-2 text-xl transition-colors", k === i ? "border-gold text-gold-light" : "border-transparent text-ivory/75 hover:text-ivory")}>{r.name}</button>)}</div>}
    <div ref={box} className="tour relative isolate overflow-hidden bg-forest-950 text-ivory">
      <div className="relative aspect-[4/5] max-h-[82svh] w-full sm:aspect-[16/9]">
        {(["night", "day"] as const).map((w) => <Image key={room.design + w} src={designPicture(room.design, w)} alt={w === when ? t.alt.replace("{room}", room.name) : ""} fill sizes="(min-width:1400px) 1300px, 100vw" quality={75} priority={priority && w === "night"} loading={priority && w === "night" ? undefined : "lazy"} className={clsx("object-cover transition-opacity duration-700", w === when ? "opacity-100" : "opacity-0")} />)}
        <canvas ref={canvas} role="application" aria-label={t.canvas.replace("{room}", room.name)} tabIndex={state === "live" ? 0 : -1} onKeyDown={key} className={clsx("absolute inset-0 size-full cursor-grab transition-opacity duration-700 active:cursor-grabbing", state === "live" ? "opacity-100" : "pointer-events-none opacity-0")} />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-forest-950/85 to-transparent" />
        {state !== "live" && state !== "none" && <button type="button" onClick={() => void start()} disabled={state === "loading"} className="btn btn-gold absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"><MoveHorizontal size={18} aria-hidden />{state === "loading" ? t.loading : t.start}</button>}
        {state === "live" && !moved && <p className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap bg-forest-950/75 px-4 py-2 text-sm"><MoveHorizontal size={18} aria-hidden />{t.hint}</p>}
        <p className="absolute left-0 top-5 bg-terra-dark px-2.5 py-1 text-xs font-semibold">{t.label}</p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 md:p-6">
        <div className="flex gap-2">{state !== "none" && <><button type="button" className={b} onClick={() => go(-1)} aria-label={t.left}><ChevronLeft size={20} /></button><button type="button" className={b} onClick={() => go(1)} aria-label={t.right}><ChevronRight size={20} /></button></>}
          <button type="button" className={clsx(b, "max-sm:hidden")} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => {}); }} aria-label={t.full}><Maximize size={18} /></button></div>
        <div role="group" aria-label={t.light} className="flex border border-ivory/35 bg-forest-950/70">{([[false, Sun, t.day], [true, Moon, t.night]] as const).map(([n, I, x]) => <button key={x} type="button" aria-pressed={night === n} onClick={() => setNight(n)} className={clsx("flex min-h-11 items-center gap-2 px-4 text-sm font-semibold transition-colors", night === n ? "bg-gold text-forest-950" : "hover:text-gold-light")}><I size={16} aria-hidden />{x}</button>)}</div>
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 text-sm leading-6 opacity-85"><p className="measure">{t.note}</p>{room.href && <Link href={room.href} className="link py-1 text-base font-medium">{t.more.replace("{room}", room.name)}</Link>}</div>
  </div>;
}
