"use client";
import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check } from "lucide-react";
import { api, ApiForm, F, Submit } from "@/components/ui/form";
import { blankSearch, BookingBar, party, toQuery, type Search } from "./booking-bar";
import { fmtDate, isDate, type Loc } from "@/lib/dates";
import { fmtMoney, D, round2 } from "@/lib/money";
import { href, pickText, tr, type Dict } from "@/lib/i18n";

type Q = { subtotal: string; discount: string; service: string; tax: string; total: string; nights: number; perNight: string };
type Row = { left: number; fits: boolean; available: boolean; quote: Q; roomType: { id: string; slug: string; name: Record<string, string>; maxOccupancy: number; sample: boolean } };
type Card = { slug: string; summary: string; facts: string };
type Method = { id: string; online: boolean };

export function Book({ l, t, methods, cards, usd, billing, who }: { l: Loc; t: Dict; methods: Method[]; cards: Card[]; usd: string | null; billing: { vatPercent: number; servicePercent: number }; who: { fullName: string; email: string; phone: string; nationality: string } | null }) {
  const [s, setS] = useState<Search>(), [rows, setRows] = useState<Row[]>(), [msg, setMsg] = useState<string | null>(null), [promo, setPromo] = useState<{ error: string | null; ok: boolean }>({ error: null, ok: false }), [pick, setPick] = useState<Row | null>(null), [want, setWant] = useState<string | null>(null), [method, setMethod] = useState(methods[0]?.id ?? "cash"), [link, setLink] = useState<{ link: string; error: string } | null>(null);
  const router = useRouter(), form = useRef<HTMLDivElement>(null);
  const search = async (x: Search) => {
    setS(x); setRows(undefined); setPick(null); setMsg(null); history.replaceState(null, "", href(l, "/book") + "?" + toQuery(x));
    const r = await api<{ results: Row[]; promoError: string | null; promoApplied: boolean }>("/availability?" + toQuery(x));
    if (!r.ok) { setMsg(Object.values(r.fields)[0] ?? r.message); setRows([]); return; }
    setRows(r.data.results); setPromo({ error: r.data.promoError, ok: r.data.promoApplied });
  };
  useEffect(() => {
    const q = new URLSearchParams(location.search), b = blankSearch(), n = (k: string, d: number) => { const v = Number(q.get(k)); return q.get(k) !== null && Number.isInteger(v) && v >= 0 ? v : d; }, a = q.get("checkIn") ?? "", z = q.get("checkOut") ?? "";
    setWant(q.get("room")); void search({ ...b, ...(isDate(a) && isDate(z) ? { checkIn: a, checkOut: z } : {}), adults: n("adults", 2) || 1, children: n("children", 0), rooms: n("rooms", 1) || 1, promo: q.get("promo") ?? "" });
  }, []); // eslint-disable-line
  // The cursor moves at once, not after a delay: a late move would steal it from a guest who has already started typing.
  const choose = (r: Row) => { flushSync(() => setPick(r)); form.current?.querySelector("input")?.focus({ preventScroll: true }); form.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const step = pick ? 2 : rows?.length ? 1 : 0, sorted = rows && [...rows].sort((a, b) => Number(b.available) - Number(a.available) || Number(b.roomType.slug === want) - Number(a.roomType.slug === want));
  if (link) return <div className="wrap py-24"><div role="alert" className="border-l-2 border-terra bg-paper p-8"><p className="text-lg">{link.error}</p><a href={href(l, link.link)} className="btn btn-forest mt-6">{t.booking.title}</a></div></div>;
  return <>
    <div className="wrap relative z-20 -mt-8">{s ? <BookingBar key={toQuery(s)} l={l} t={t} value={s} onSearch={search} className="shadow-xl" /> : <div className="h-[313px] bg-paper shadow-xl lg:h-[82px]" />}</div>
    <div className="wrap pb-24 pt-10">
      <ol className="flex flex-wrap gap-x-8 gap-y-2 text-sm">{t.book.steps.map((x, i) => <li key={x} aria-current={i === step ? "step" : undefined} className={clsx("flex items-center gap-2 border-b-2 py-2", i === step ? "border-gold font-semibold" : i < step ? "border-forest-600" : "border-transparent text-ink-soft")}>{i < step && <Check size={15} aria-hidden />}{x}</li>)}</ol>
      <div aria-live="polite">{msg && <p className="mt-8 border-l-2 border-terra bg-terra/10 px-5 py-4 text-terra-dark">{msg}</p>}{promo.error && <p className="mt-8 border-l-2 border-terra bg-terra/10 px-5 py-4 text-terra-dark">{promo.error}</p>}{promo.ok && <p className="mt-8 border-l-2 border-forest-600 bg-forest-100 px-5 py-4">{t.book.promoApplied}: {s?.promo}</p>}</div>
      <div className="mt-10 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <section><h2 className="text-3xl text-forest-900">{t.book.results}</h2>
          {!rows ? <div aria-busy className="mt-6 space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-[300px] animate-pulse bg-sand-200 sm:h-44" />)}</div>
            : !sorted!.length ? !msg && <div className="mt-6 border border-sand-300 bg-paper p-8"><p className="display text-2xl">{t.rooms.none}</p><p className="mt-2 leading-7">{t.rooms.noneText}</p><a href={href(l, "/contact")} className="btn btn-forest mt-5">{t.facilities.ask}</a></div>
            : <>{sorted!.every((r) => !r.available) && <div className="mt-6 border border-sand-300 bg-paper p-8"><p className="display text-2xl">{t.book.noResults}</p><p className="mt-2">{t.book.noResultsText}</p></div>}
              <ul className="mt-4">{sorted!.map((r) => { const c = cards.find((x) => x.slug === r.roomType.slug), on = pick?.roomType.id === r.roomType.id; return <li key={r.roomType.id} className={clsx("border-b border-sand-300 py-7 transition-colors", on && "-mx-5 bg-forest-100 px-5", !r.available && "text-ink-soft")}>
                <div className="flex flex-wrap items-start justify-between gap-5"><div className="max-w-md"><h3 className="text-2xl">{pickText(r.roomType.name, l)}{r.roomType.sample && <span className="ml-3 bg-terra-dark px-2 py-0.5 align-middle font-sans text-xs font-semibold text-white">{t.rooms.sample}</span>}</h3><p className="mt-1 leading-7 text-ink-soft">{c?.summary}</p><p className="text-sm">{c?.facts}</p>{r.available && r.left <= 3 && <p className="mt-1 text-sm font-medium text-terra">{tr(t.book.left, { n: r.left })}</p>}{!r.available && <p className="mt-1 text-sm font-medium">{r.fits ? t.book.soldOut : t.book.tooSmall}</p>}</div>
                  <div className="sm:text-right"><p className={clsx("display text-2xl", r.available ? "text-forest-900" : "text-ink-soft")}>{fmtMoney(r.quote.total)}</p><p className="text-sm text-ink-soft">{t.book.total}, {r.quote.nights === 1 ? t.book.oneNight : tr(t.book.nights, { n: r.quote.nights })}</p><p className="text-sm text-ink-soft">{fmtMoney(r.quote.perNight)} {t.book.avgNight}</p>{r.available && <button type="button" onClick={() => choose(r)} aria-pressed={on} className={clsx("btn mt-3", on ? "btn-line" : "btn-forest")}>{on && <Check size={17} aria-hidden />}{t.rooms.select}</button>}</div></div></li>; })}</ul></>}
          {pick && s && <div ref={form} className="scroll-mt-24 pt-14"><h2 className="text-3xl text-forest-900">{t.book.details}</h2>
            <ApiForm to="/bookings" className="mt-6 grid gap-5 sm:grid-cols-2" label={t.book.details}
              build={(d) => ({ checkIn: s.checkIn, checkOut: s.checkOut, adults: s.adults, children: s.children, rooms: s.rooms, promo: promo.ok ? s.promo : undefined, roomTypeId: pick.roomType.id, guest: { fullName: d["guest.fullName"], email: d["guest.email"], phone: d["guest.phone"], nationality: d["guest.nationality"] }, paymentMethod: method, specialRequests: d.specialRequests, eta: d.eta, locale: l, acceptTerms: d.acceptTerms })}
              onDone={(d) => { sessionStorage.setItem("aih:" + d.ref, href(l, d.link)); if (d.checkoutUrl) location.assign(d.checkoutUrl); else if (d.paymentError) setLink({ link: d.link, error: d.paymentError }); else router.push(href(l, d.link)); }}>
              <F name="guest.fullName" label={t.book.fullName} autoComplete="name" defaultValue={who?.fullName} required /><F name="guest.email" type="email" label={t.book.email} autoComplete="email" defaultValue={who?.email} required /><F name="guest.phone" type="tel" label={t.book.phone} autoComplete="tel" placeholder="+251 9…" defaultValue={who?.phone} required /><F name="guest.nationality" label={t.book.nationality} autoComplete="country-name" defaultValue={who?.nationality} />
              <F name="eta" type="time" label={t.book.eta} /><span className="hidden sm:block" /><F name="specialRequests" type="area" label={t.book.requests} className="sm:col-span-2" rows={3} maxLength={1000} />
              <fieldset className="mt-4 sm:col-span-2"><legend className="display text-3xl text-forest-900">{t.book.payment}</legend><div className="mt-5 divide-y divide-sand-300 border border-sand-300 bg-paper">{methods.map((m) => { const [n, x] = t.book.methods[m.id as keyof Dict["book"]["methods"]] ?? [m.id, ""]; return <label key={m.id} className={clsx("flex cursor-pointer items-start gap-4 px-5 py-4", method === m.id && "bg-forest-100")}><input type="radio" name="pm" checked={method === m.id} onChange={() => setMethod(m.id)} className="mt-1.5 size-4 accent-forest-700" /><span><span className="font-semibold">{n}</span><span className="block text-sm leading-6 text-ink-soft">{x}</span></span></label>; })}</div></fieldset>
              <F name="acceptTerms" type="check" label={t.book.terms} className="sm:col-span-2"><a href={href(l, "/terms")} target="_blank" className="link ml-2">{t.footer.terms}</a></F>
              <div className="sm:col-span-2"><Submit className="btn-gold w-full sm:w-auto" wait={t.book.working}>{t.book.confirm}</Submit><p className="mt-3 text-sm text-ink-soft">{t.book.secure}</p></div>
            </ApiForm></div>}
        </section>
        <aside>{pick && s && <div className="sticky top-24 border-t-4 border-gold bg-paper p-7 shadow-sm"><h2 className="text-2xl">{t.book.summary}</h2><p className="mt-3 font-medium">{pickText(pick.roomType.name, l)}</p><p className="leading-7 text-ink-soft">{fmtDate(s.checkIn, undefined, l)} – {fmtDate(s.checkOut, undefined, l)}<br />{party(s, t)}</p>
          <dl className="mt-5 space-y-2 border-t border-sand-300 pt-4 tabular-nums">{([[t.book.subtotal, pick.quote.subtotal], Number(pick.quote.discount) > 0 && [t.book.discount, "-" + pick.quote.discount], [`${t.book.service} ${billing.servicePercent}%`, pick.quote.service], [`${t.book.tax} ${billing.vatPercent}%`, pick.quote.tax]].filter(Boolean) as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd>{fmtMoney(v, "ETB", 2)}</dd></div>)}<div className="flex items-baseline justify-between border-t border-sand-300 pt-3"><dt className="font-semibold">{t.book.total}</dt><dd className="display text-2xl text-forest-900">{fmtMoney(pick.quote.total, "ETB", 2)}</dd></div></dl>
          {usd && <p className="mt-3 text-sm text-ink-soft">{tr(t.book.usdNote, { usd: fmtMoney(round2(D(pick.quote.total).div(usd)), "USD", 2), rate: Number(usd) })}</p>}</div>}</aside>
      </div>
    </div></>;
}
