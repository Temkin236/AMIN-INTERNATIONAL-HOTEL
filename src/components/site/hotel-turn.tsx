"use client";
import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/lib/i18n";

const N = 25, FRONT = 12, src = (i: number) => `/design/hotel/${String(i).padStart(2, "0")}.webp`;

/** The hotel as a lit model. It turns a little with the page and follows a finger, a mouse or the arrow keys. */
export function HotelTurn({ t, className }: { t: Dict["house"]; className?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pos = useRef(FRONT), [ready, setReady] = useState(false), [at, setAt] = useState(FRONT), paint = useRef<(p: number) => void>(() => {});
  useEffect(() => {
    const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }; if (n.connection?.saveData || /2g|3g/.test(n.connection?.effectiveType ?? "")) return;
    let dead = false, raf = 0; const el = box.current!, still = matchMedia("(prefers-reduced-motion: reduce)").matches, imgs: HTMLImageElement[] = []; let goal = FRONT, touched = false, seen = false, held: { x: number; p: number } | null = null;
    const draw = () => { // two neighbouring angles are mixed, so 25 pictures read as one smooth turn
      const c = canvas.current; if (!c) return; const g = c.getContext("2d")!, p = Math.max(0, Math.min(N - 1, pos.current)), a = Math.floor(p), f = p - a; g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
      if (f < 0.03 || !imgs[a + 1]) return void g.drawImage(imgs[a], 0, 0, c.width, c.height);
      g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 - f; g.drawImage(imgs[a], 0, 0, c.width, c.height); g.globalAlpha = f; g.drawImage(imgs[a + 1], 0, 0, c.width, c.height);
    };
    const tick = () => { raf = 0; if (dead) return; const d = goal - pos.current; pos.current = still || Math.abs(d) < 0.01 ? goal : pos.current + d * 0.12; draw(); if (pos.current !== goal) raf = requestAnimationFrame(tick); else if (goal !== Math.round(goal) && !held) { goal = Math.round(goal); raf = requestAnimationFrame(tick); } else setAt(Math.round(goal)); };
    const to = (p: number) => { goal = Math.max(0, Math.min(N - 1, p)); if (imgs.length === N && !raf) raf = requestAnimationFrame(tick); };
    paint.current = (p) => { touched = true; to(p); };
    const scroll = () => { if (touched || still || !seen) return; const r = el.getBoundingClientRect(), k = (r.top + r.height / 2) / innerHeight; to(FRONT + (k - 0.5) * 17); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen || imgs.length) return;
      void Promise.all(Array.from({ length: N }, async (_, i) => { const m = new Image(); m.src = src(i); await m.decode(); return m; })).then((all) => { if (dead) return; imgs.push(...all); const c = canvas.current!; c.width = all[0].naturalWidth; c.height = all[0].naturalHeight; pos.current = FRONT; draw(); setReady(true); scroll(); }).catch(() => {});
    }, { rootMargin: "300px" }); io.observe(el); addEventListener("scroll", scroll, { passive: true });
    const down = (e: PointerEvent) => { held = { x: e.clientX, p: pos.current }; el.setPointerCapture(e.pointerId); }, move = (e: PointerEvent) => { if (held) paint.current(held.p - ((e.clientX - held.x) / el.clientWidth) * N * 0.9); }, up = () => { held = null; paint.current(Math.round(goal)); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); removeEventListener("scroll", scroll); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, []);
  return <figure className={className}>
    <div ref={box} className="relative cursor-grab select-none active:cursor-grabbing" style={{ aspectRatio: "1000 / 1080", touchAction: "pan-y" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(FRONT)} alt={t.alt} width={1000} height={1080} loading="lazy" draggable={false} className={ready ? "absolute inset-0 size-full opacity-0" : "absolute inset-0 size-full"} />
      <canvas ref={canvas} aria-hidden className={ready ? "absolute inset-0 size-full" : "hidden"} />
    </div>
    {ready && <input type="range" min={0} max={N - 1} value={at} onChange={(e) => { setAt(+e.target.value); paint.current(+e.target.value); }} aria-label={t.turn} className="turn mx-auto mt-1 block h-11 w-56" />}
    <figcaption className="py-2 text-center text-xs leading-5 text-ivory/80">{t.note}</figcaption>
  </figure>;
}
