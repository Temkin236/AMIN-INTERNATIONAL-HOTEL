"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";

/** The still shows at once. The live scene replaces it only on devices and connections that can carry it. */
export function TerrainHero() {
  const ref = useRef<HTMLCanvasElement>(null), [live, setLive] = useState(false);
  useEffect(() => {
    const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || n.connection?.saveData || /2g|3g/.test(n.connection?.effectiveType ?? "") || (n.deviceMemory ?? 8) < 3) return;
    const g = document.createElement("canvas").getContext("webgl2"); if (!g) return;
    const info = g.getExtension("WEBGL_debug_renderer_info"), soft = info && /swiftshader|llvmpipe|software/i.test(String(g.getParameter(info.UNMASKED_RENDERER_WEBGL))); g.getExtension("WEBGL_lose_context")?.loseContext();
    if (soft && !location.hash.includes("live")) return;
    let stop: (() => void) | undefined, gone = false;
    const start = async () => { const { createTerrain, VIEWS } = await import("@/components/terrain/scene"); if (gone || !ref.current) return; const small = innerWidth < 800; const s = await createTerrain(ref.current, { view: VIEWS.hero, drift: true, detail: small ? 0.7 : 1.3, dpr: Math.min(devicePixelRatio, small ? 1.4 : 1.6) }); if (gone) return s.dispose(); stop = s.dispose; setLive(true); };
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 400)), h = idle(() => void start().catch(() => {}));
    return () => { gone = true; window.cancelIdleCallback?.(h as number); stop?.(); };
  }, []);
  return <div className="absolute inset-0 -z-10 bg-forest-950" aria-hidden>
    <Image src="/terrain/stills/hero-tall.webp" alt="" fill priority sizes="100vw" className="object-cover portrait:block landscape:hidden" quality={75} />
    <Image src="/terrain/stills/hero.webp" alt="" fill priority sizes="100vw" className="object-cover landscape:block portrait:hidden" quality={75} />
    <canvas ref={ref} className={clsx("absolute inset-0 size-full transition-opacity duration-[1600ms]", live ? "opacity-100" : "opacity-0")} />
  </div>;
}
