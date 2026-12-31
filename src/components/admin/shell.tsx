"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { BarChart3, Bed, BedDouble, Bell, BookOpen, Boxes, BrushCleaning, CalendarDays, ChefHat, ChevronsLeft, ChevronsRight, CreditCard, DoorOpen, Image as Img, KeyRound, LayoutDashboard, Lightbulb, LogOut, Megaphone, Menu, Plus, ScrollText, Search, Settings, Users, Utensils, UserRound, Wallet, Wrench, MessageSquare, MapPin, X, type LucideIcon } from "lucide-react";
import { api } from "@/components/ui/form";
import { fmtDateTime } from "@/lib/dates";

const icons: Record<string, LucideIcon> = { BarChart3, Bed, BedDouble, BookOpen, Boxes, BrushCleaning, CalendarDays, ChefHat, CreditCard, DoorOpen, Img, KeyRound, LayoutDashboard, Lightbulb, Megaphone, ScrollText, Settings, Users, Utensils, UserRound, Wallet, Wrench, MessageSquare, MapPin };
export type Nav = { title: string; items: { href: string; label: string; icon: string; match?: string[]; count?: number }[] }[];
type Note = { id: string; title: string; body: string; link: string | null; created_at: string; read: boolean };

export function Shell({ nav, user, unread: first, search, create, demo, children }: { nav: Nav; user: { name: string; role: string }; unread: number; search: boolean; create: boolean; demo: boolean; children: React.ReactNode }) {
  const path = usePathname(), [slim, setSlim] = useState(false), [open, setOpen] = useState(false);
  useEffect(() => setSlim(localStorage.getItem("aih:slim") === "1"), []);
  useEffect(() => setOpen(false), [path]);
  const flip = () => { setSlim(!slim); localStorage.setItem("aih:slim", slim ? "0" : "1"); };
  const hit = (i: Nav[0]["items"][0]) => i.href === "/admin" ? path === "/admin" : [i.href, ...(i.match ?? [])].some((h) => path === h || path.startsWith(h + "/"));
  return <div className={clsx("lg:grid print:block", slim ? "lg:grid-cols-[4.5rem_1fr]" : "lg:grid-cols-[15.5rem_1fr]")}>
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-gold focus:p-3">Skip to content</a>
    {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-forest-950/60 lg:hidden" />}
    <aside className={clsx("no-print z-50 flex h-svh flex-col bg-forest-950 text-ivory max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-72 max-lg:transition-transform lg:sticky lg:top-0", !open && "max-lg:invisible max-lg:-translate-x-full")}>
      <div className="flex h-16 shrink-0 items-center justify-between px-5"><Link href="/admin" aria-label="Dashboard home"><Image src={slim ? "/brand/mark-gold.svg" : "/brand/logo-ivory.svg"} alt="" width={slim ? 40 : 200} height={40} unoptimized className="h-9 w-auto" /></Link><button className="grid size-10 place-items-center lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}><X size={20} /></button></div>
      <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 pb-6 [scrollbar-color:#27654f_transparent] [scrollbar-width:thin]">{nav.map((g) => <div key={g.title} className="mt-4">{slim ? <hr className="mx-2 border-ivory/15" /> : <p className="px-3 pb-1 text-[.8rem] text-ivory/60">{g.title}</p>}<ul>{g.items.map((i) => { const I = icons[i.icon] ?? Bed, on = hit(i); return <li key={i.href}><Link href={i.href} title={slim ? i.label : undefined} aria-current={on ? "page" : undefined} className={clsx("flex min-h-10 items-center gap-3 px-3 py-1.5 text-[.95rem] transition-colors", on ? "bg-forest-700 font-semibold" : "text-ivory/85 hover:bg-forest-800", slim && "lg:justify-center")}><I size={18} strokeWidth={1.7} aria-hidden className={on ? "text-gold-light" : undefined} /><span className={clsx(slim && "lg:sr-only")}>{i.label}</span>{!!i.count && <span className={clsx("ml-auto bg-gold px-1.5 text-xs font-semibold text-forest-950", slim && "lg:sr-only")}>{i.count}</span>}</Link></li>; })}</ul></div>)}</nav>
      <button onClick={flip} className="hidden h-12 shrink-0 items-center gap-3 border-t border-ivory/10 px-6 text-sm text-ivory/75 hover:text-ivory lg:flex" aria-label={slim ? "Widen the menu" : "Narrow the menu"}>{slim ? <ChevronsRight size={18} /> : <><ChevronsLeft size={18} />Narrow the menu</>}</button>
    </aside>
    <div className="min-w-0">
      <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-(--color-line) bg-white px-3 md:px-8"><button className="grid size-11 place-items-center lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={22} /></button>{search && <Find />}<div className="ml-auto flex items-center gap-1.5">{create && <Link href="/admin/reservations/new" className="btn btn-gold btn-sm"><Plus size={17} aria-hidden /><span className="max-sm:sr-only">New reservation</span></Link>}<Bells first={first} /><Me {...user} /></div></header>
      {demo && <p className="no-print bg-terra-dark px-4 py-1.5 text-center text-sm text-white">Demonstration data. None of these guests, rooms or figures are real.</p>}
      <main id="main">{children}</main>
    </div>
  </div>;
}
function useAway(close: () => void) { const ref = useRef<HTMLDivElement>(null); useEffect(() => { const h = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) close(); }; document.addEventListener("pointerdown", h); document.addEventListener("keydown", h); return () => { document.removeEventListener("pointerdown", h); document.removeEventListener("keydown", h); }; }, [close]); return ref; }
function Find() {
  const [q, setQ] = useState(""), [xs, setXs] = useState<{ kind: string; label: string; href: string }[] | null>(null), ref = useAway(() => setXs(null)), router = useRouter();
  useEffect(() => { if (q.trim().length < 2) { setXs(null); return; } let live = true; const h = setTimeout(async () => { const r = await api("/search?q=" + encodeURIComponent(q)); if (live && r.ok) setXs(r.data.items); }, 250); return () => { live = false; clearTimeout(h); }; }, [q]);
  return <div ref={ref} className="relative w-full max-w-md"><form role="search" onSubmit={(e) => { e.preventDefault(); setXs(null); router.push("/admin/reservations?q=" + encodeURIComponent(q)); }}><Search size={17} aria-hidden className="absolute left-3 top-3 text-ink-soft" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guests and bookings" placeholder="Guest, phone or reference" className="field !min-h-10 !pl-9" /></form>
    {xs && <ul className="absolute inset-x-0 top-full z-10 mt-1 border border-(--color-line) bg-white py-1 shadow-xl">{xs.length ? xs.map((x) => <li key={x.href + x.kind}><Link href={x.href} onClick={() => { setXs(null); setQ(""); }} className="flex justify-between gap-3 px-4 py-2.5 hover:bg-[#f7f5ef]"><span className="truncate">{x.label}</span><span className="text-sm text-ink-soft">{x.kind}</span></Link></li>) : <li className="px-4 py-3 text-ink-soft">Nothing found</li>}</ul>}</div>;
}
function Bells({ first }: { first: number }) {
  const [n, setN] = useState(first), [xs, setXs] = useState<Note[] | null>(null), ref = useAway(() => setXs(null));
  useEffect(() => { const h = setInterval(async () => { if (document.hidden) return; const r = await api("/notifications"); if (r.ok) setN(r.data.unread); }, 60_000); return () => clearInterval(h); }, []);
  const open = async () => { if (xs) return setXs(null); const r = await api("/notifications"); if (r.ok) { setXs(r.data.items); if (r.data.unread) { await api("/notifications/read", "POST"); setN(0); } } };
  return <div ref={ref} className="relative"><button onClick={open} aria-expanded={!!xs} aria-label={n ? `Notifications, ${n} new` : "Notifications"} className="relative grid size-11 place-items-center"><Bell size={20} strokeWidth={1.7} />{n > 0 && <span className="absolute right-1 top-1 min-w-5 bg-terra px-1 text-center text-xs font-semibold leading-5 text-white">{n > 99 ? "99+" : n}</span>}</button>
    {xs && <div className="absolute -right-12 top-full z-10 mt-1 max-h-[70svh] w-[min(23rem,92vw)] overflow-y-auto border border-(--color-line) bg-white shadow-xl sm:right-0"><p className="display border-b border-(--color-line) px-5 py-3 text-lg">Notifications</p>{xs.length ? <ul>{xs.map((x) => <li key={x.id} className={clsx("border-b border-(--color-line)", !x.read && "bg-[#fbf6e6]")}><Link href={x.link ?? "/admin"} onClick={() => setXs(null)} className="block px-5 py-3 hover:bg-[#f7f5ef]"><span className="font-medium">{x.title}</span>{x.body && <span className="block text-sm leading-5 text-ink-soft">{x.body}</span>}<span className="text-xs text-ink-soft">{fmtDateTime(x.created_at)}</span></Link></li>)}</ul> : <p className="px-5 py-8 text-center text-ink-soft">Nothing new</p>}</div>}</div>;
}
function Me({ name, role }: { name: string; role: string }) {
  const [open, set] = useState(false), ref = useAway(() => set(false));
  return <div ref={ref} className="relative"><button onClick={() => set(!open)} aria-expanded={open} aria-label={`Your account, ${name}`} className="grid size-10 place-items-center bg-forest-900 font-semibold text-ivory">{name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</button>
    {open && <div className="absolute right-0 top-full z-10 mt-1 w-64 border border-(--color-line) bg-white py-2 shadow-xl"><p className="px-5 py-2"><span className="block font-semibold">{name}</span><span className="text-sm text-ink-soft">{role}</span></p><button className="flex w-full items-center gap-3 px-5 py-2.5 hover:bg-[#f7f5ef]" onClick={async () => { const r = await api("/attendance", "POST", {}); window.dispatchEvent(new CustomEvent("toast", { detail: r.ok ? { text: r.data.state === "in" ? "Clocked in" : "Clocked out" } : { text: r.message, bad: true } })); set(false); }}><DoorOpen size={17} />Clock in or out</button><Link href="/admin/password" className="flex items-center gap-3 px-5 py-2.5 hover:bg-[#f7f5ef]"><KeyRound size={17} />Change password</Link><button className="flex w-full items-center gap-3 px-5 py-2.5 hover:bg-[#f7f5ef]" onClick={async () => { await api("/auth/logout", "POST"); location.assign("/admin/login"); }}><LogOut size={17} />Sign out</button></div>}</div>;
}
