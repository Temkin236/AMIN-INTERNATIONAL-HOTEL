"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Globe, Menu, User, X } from "lucide-react";
import clsx from "clsx";
import { href, LOCALE_NAMES, LOCALES, type Dict, type Locale } from "@/lib/i18n";

export function Header({ l, t }: { l: Locale; t: Dict }) {
  const [solid, setSolid] = useState(false), [open, setOpen] = useState(false), path = usePathname(), dlg = useRef<HTMLDialogElement>(null);
  const bare = path.replace(/^\/(en|am|om)(?=\/|$)/, "") || "/";
  useEffect(() => { const f = () => setSolid(scrollY > 40); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { const d = dlg.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const items: [string, string][] = [["/", t.nav.home], ["/about", t.nav.about], ["/rooms", t.nav.rooms], ["/restaurant", t.nav.restaurant], ["/facilities", t.nav.facilities], ["/discover", t.nav.experiences], ["/gallery", t.nav.gallery], ["/contact", t.nav.contact]];
  const on = (p: string) => (p === "/" ? bare === "/" : bare.startsWith(p));
  return <div className={clsx("no-print fixed inset-x-0 top-0 z-40 text-ivory transition-[background-color,box-shadow] duration-500", solid ? "bg-forest-900 shadow-[0_1px_0_rgb(200_163_90/.35)]" : "bg-linear-to-b from-forest-950/75 to-transparent")}>
    <div className={clsx("mx-auto flex max-w-[100rem] items-center gap-3 px-4 transition-[height] duration-500 sm:gap-6 md:px-10", solid ? "h-16" : "h-20 md:h-24")}>
      <Link href={href(l, "/")} aria-label="Amin International Hotel" className="shrink-0"><Image src="/brand/logo-ivory.svg" alt="" width={300} height={64} unoptimized priority className={clsx("w-auto transition-[height] duration-500", solid ? "h-8 sm:h-9" : "h-9 sm:h-11 md:h-12")} /></Link>
      <nav aria-label={t.nav.menu} className="ml-auto hidden xl:block"><ul className="flex gap-5 text-[.93rem] 2xl:gap-7">{items.map(([p, n]) => <li key={p}><Link href={href(l, p)} aria-current={on(p) ? "page" : undefined} className={clsx("block whitespace-nowrap border-b py-1.5 transition-colors", on(p) ? "border-gold" : "border-transparent hover:border-ivory/50")}>{n}</Link></li>)}</ul></nav>
      <div className="ml-auto flex items-center gap-1 xl:ml-2">
        <Lang l={l} bare={bare} t={t} className="hidden md:block" />
        <Link href={href(l, "/account")} aria-label={t.nav.account} title={t.nav.account} className="hidden size-11 place-items-center hover:text-gold-light md:grid"><User size={19} strokeWidth={1.6} /></Link>
        <Link href={href(l, "/book")} className="btn btn-gold ml-2 !min-h-11 !px-3 text-sm sm:!px-5 sm:text-[.95rem]">{t.nav.book}</Link>
        <button onClick={() => setOpen(true)} aria-label={t.nav.menu} className="grid size-11 place-items-center xl:hidden"><Menu size={24} strokeWidth={1.5} /></button>
      </div>
    </div>
    <dialog ref={dlg} onClose={() => setOpen(false)} aria-label={t.nav.menu} className="m-0 h-dvh max-h-none w-screen max-w-none bg-forest-950 text-ivory backdrop:bg-transparent">
      <div className="flex h-full flex-col overflow-y-auto px-6 pb-8 pt-5">
        <div className="flex items-center justify-between"><Image src="/brand/logo-ivory.svg" alt="" width={300} height={64} unoptimized className="h-10 w-auto" /><button onClick={() => setOpen(false)} aria-label={t.nav.close} className="grid size-11 place-items-center"><X size={26} strokeWidth={1.5} /></button></div>
        <ul className="my-auto py-8">{items.map(([p, n]) => <li key={p}><Link href={href(l, p)} aria-current={on(p) ? "page" : undefined} className={clsx("display block py-2 text-[clamp(1.6rem,7vw,2.3rem)]", on(p) && "text-gold-light")}>{n}</Link></li>)}</ul>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ivory/20 pt-5"><ul className="flex gap-5">{LOCALES.map((x) => <li key={x}><a href={href(x, bare)} lang={x} aria-current={x === l ? "true" : undefined} className={x === l ? "text-gold-light" : ""}>{LOCALE_NAMES[x]}</a></li>)}</ul><Link href={href(l, "/account")} className="flex items-center gap-2"><User size={18} />{t.nav.account}</Link></div>
      </div>
    </dialog>
  </div>;
}
function Lang({ l, bare, t, className }: { l: Locale; bare: string; t: Dict; className?: string }) {
  return <details className={clsx("group relative", className)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
    <summary aria-label={`${t.nav.language}: ${LOCALE_NAMES[l]}`} className="flex h-11 list-none items-center gap-1.5 px-2 text-sm uppercase hover:text-gold-light [&::-webkit-details-marker]:hidden"><Globe size={18} strokeWidth={1.6} />{l}</summary>
    <ul className="absolute right-0 top-full min-w-44 bg-paper py-2 text-ink shadow-xl">{LOCALES.map((x) => <li key={x}><a href={href(x, bare)} lang={x} aria-current={x === l ? "true" : undefined} className={clsx("block px-5 py-2.5 hover:bg-sand-200", x === l && "font-semibold")}>{LOCALE_NAMES[x]}</a></li>)}</ul>
  </details>;
}
