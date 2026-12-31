"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import clsx from "clsx";
type Spot = { slug: string; name: string; summary: string; href: string; uv: [number, number] };
type Scene = Awaited<ReturnType<typeof import("@/components/terrain/scene").createTerrain>>;

/** The region as a relief you can turn. Every place is also a plain link in the list, so nothing depends on the 3D view. */
export function RegionMap({ spots, start, title, hint, cta }: { spots: Spot[]; start?: string; title: string; hint: string; cta: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), pins = useRef<Record<string, HTMLButtonElement | null>>({}), scene = useRef<Scene>(null), views = useRef<any>(null);
  const [on, setOn] = useState<string | null>(start ?? null), [state, setState] = useState<"wait" | "live" | "still">("wait");
  useEffect(() => {
    let gone = false;
    const el = canvas.current!, io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      try {
        const m = await import("@/components/terrain/scene"); if (gone) return; views.current = m.VIEWS;
        const s = await m.createTerrain(el, { view: m.VIEWS.region, detail: innerWidth < 800 ? 0.8 : 1.4, interactive: true, warmth: 0.7, onFrame: (project) => { for (const p of spots) { const b = pins.current[p.slug]; if (!b) continue; const q = project(...p.uv); b.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; b.style.opacity = q.visible ? "1" : "0"; b.style.pointerEvents = q.visible ? "auto" : "none"; } } });
        if (gone) return s.dispose(); scene.current = s; setState("live");
        if (start && m.VIEWS[start]) s.go({ ...m.VIEWS[start], dist: m.VIEWS[start].dist * 1.6, tilt: 42 });
      } catch { setState("still"); }
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => { gone = true; io.disconnect(); scene.current?.dispose(); scene.current = null; };
  }, [spots, start]);
  const go = (p: Spot | null) => { setOn(p?.slug ?? null); const v = views.current; if (v) scene.current?.go(p ? { at: p.uv, dist: 4.6, tilt: 38 } : v.region); };
  const cur = spots.find((s) => s.slug === on);
  const Btn = ({ label, f, children }: { label: string; f: () => void; children: React.ReactNode }) => <button type="button" onClick={f} aria-label={label} title={label} className="grid size-11 place-items-center bg-forest-950/80 text-ivory hover:bg-forest-800">{children}</button>;
  return <section aria-label={title} className="grid bg-forest-950 text-ivory lg:grid-cols-[minmax(0,1fr)_24rem]">
    <div className="relative h-[62svh] min-h-96 overflow-hidden lg:h-[80svh]">
      <Image src="/terrain/stills/region.webp" alt="" fill sizes="(min-width:1024px) 75vw, 100vw" className={clsx("object-cover", state === "live" && "invisible")} />
      <canvas ref={canvas} className={clsx("absolute inset-0 size-full cursor-grab active:cursor-grabbing", state !== "live" && "opacity-0")} aria-hidden />
      {state === "live" && <><div className="pointer-events-none absolute inset-0">{spots.map((p) => <button type="button" key={p.slug} ref={(n) => { pins.current[p.slug] = n; }} onClick={() => go(p)} tabIndex={-1} aria-hidden className="group pointer-events-auto absolute left-0 top-0 size-0 opacity-0">
        <span className={clsx("absolute -left-2 -top-2 size-4 rounded-full border-2 border-forest-950 shadow-lg transition-transform", on === p.slug ? "scale-125 bg-gold" : "bg-ivory group-hover:scale-125")} /><span className={clsx("absolute bottom-3.5 left-0 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 text-sm", on === p.slug ? "bg-gold text-forest-950" : "bg-forest-950/80")}>{p.name}</span></button>)}</div>
        <div className="absolute bottom-4 right-4 flex gap-px"><Btn label="Turn left" f={() => scene.current?.turnBy(-30)}><RotateCcw size={18} /></Btn><Btn label="Turn right" f={() => scene.current?.turnBy(30)}><RotateCw size={18} /></Btn><Btn label="Closer" f={() => scene.current?.zoomBy(0.75)}><ZoomIn size={18} /></Btn><Btn label="Further" f={() => scene.current?.zoomBy(1.33)}><ZoomOut size={18} /></Btn></div></>}
    </div>
    <div className="flex flex-col border-ivory/15 p-6 lg:h-[80svh] lg:overflow-y-auto lg:border-l lg:p-8">
      <h2 className="text-2xl">{title}</h2><p className="mt-2 text-sm leading-6 text-ivory/75">{hint}</p>
      <ul className="mt-5 border-t border-ivory/15">{spots.map((p) => <li key={p.slug} className="border-b border-ivory/15"><button type="button" aria-expanded={on === p.slug} onClick={() => go(on === p.slug ? null : p)} className={clsx("display w-full py-3.5 text-left text-lg hover:text-gold-light", on === p.slug && "text-gold-light")}>{p.name}</button>{cur?.slug === p.slug && <div className="pb-5"><p className="text-[.95rem] leading-7 text-ivory/85">{p.summary}</p><Link href={p.href} className="link mt-2 inline-block py-1">{cta}</Link></div>}</li>)}</ul>
    </div>
  </section>;
}
