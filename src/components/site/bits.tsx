import Image from "next/image";
import Link from "next/link";
import clsx from "clsx";
import type { ReactNode } from "react";
import type { Media } from "@/server/public";
import { pickText, type Dict } from "@/lib/i18n";

export const Contours = ({ className }: { className?: string }) => <div aria-hidden className={clsx("pointer-events-none absolute inset-0 bg-cover bg-center opacity-25", className)} style={{ backgroundImage: "url(/terrain/contours.svg)" }} />;

/** Regional pictures always carry a visible credit, and always say they are not the hotel. */
export function Photo({ m, l, t, sizes, className, ratio = "aspect-[4/3]", priority, credit = true }: { m: Media; l: string; t: Dict; sizes: string; className?: string; ratio?: string; priority?: boolean; credit?: boolean }) {
  return <figure className={className}>
    <div className={clsx("photo relative bg-forest-900", ratio)}><Image src={m.path} alt={pickText(m.alt, l) || m.title} fill sizes={sizes} className="object-cover" priority={priority} quality={75} unoptimized={m.path.startsWith("/media/")} /></div>
    {credit && m.origin !== "hotel" && <figcaption className="mt-2 text-xs leading-5 opacity-75">{t.common.regional}. {m.author}, {m.license_url ? <a href={m.license_url} className="link" rel="license noopener" target="_blank">{m.license}</a> : m.license}</figcaption>}
  </figure>;
}
export function PageHead({ title, intro, still, children, tall }: { title: ReactNode; intro?: ReactNode; still?: string; children?: ReactNode; tall?: boolean }) {
  return <header className="relative isolate overflow-hidden bg-forest-950 text-ivory">
    {still ? <><Image src={`/terrain/stills/${still}.webp`} alt="" fill priority sizes="100vw" className="-z-10 object-cover" quality={75} /><div className="absolute inset-0 -z-10 bg-linear-to-t from-forest-950 via-forest-950/45 to-forest-950/50" /></> : <Contours className="-z-10" />}
    <div className={clsx("wrap flex flex-col justify-end pb-12 pt-36 md:pb-16", tall ? "min-h-[72svh]" : "min-h-[44svh]")}>
      <h1 className="display max-w-4xl text-[clamp(2.4rem,6vw,4.9rem)] leading-[1.05]">{title}</h1>
      {intro && <p className="measure mt-5 text-lg leading-8 text-ivory/85">{intro}</p>}
      {children}
    </div>
  </header>;
}
export const Blank = ({ title, text, action, href }: { title: string; text: string; action?: string; href?: string }) => <div className="relative isolate overflow-hidden border border-sand-300 bg-paper px-6 py-14 md:px-14"><Contours className="-z-10 opacity-20" /><h2 className="text-2xl md:text-3xl">{title}</h2><p className="measure mt-3 leading-7 text-ink-soft">{text}</p>{action && <Link href={href!} className="btn btn-forest mt-7">{action}</Link>}</div>;
export const Paragraphs = ({ text, className }: { text: string; className?: string }) => <>{text.split(/\n\n+/).filter(Boolean).map((p, i) => <p key={i} className={clsx("measure leading-8", i > 0 && "mt-5", className)}>{p}</p>)}</>;
