"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import clsx from "clsx";
import { api, ApiForm, F, Submit } from "@/components/ui/form";
import type { Dict } from "@/lib/i18n";

/** The provider can take a moment to answer. Look again a few times, then leave it to the webhook and the hourly check. */
export function Checking({ text }: { text: string }) {
  const r = useRouter(), [n, set] = useState(0);
  useEffect(() => { if (n > 11) return; const h = setTimeout(() => { r.refresh(); set(n + 1); }, 4000); return () => clearTimeout(h); }, [n, r]);
  return <p role="status" className="flex items-center gap-3 bg-forest-100 px-5 py-4">{n <= 11 && <span className="size-4 animate-spin rounded-full border-2 border-forest-700 border-t-transparent" aria-hidden />}{text}</p>;
}
export function PayNow({ ref_, k, methods, t }: { ref_: string; k?: string; methods: string[]; t: Dict }) {
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const go = async (method: string) => { setBusy(method); setErr(""); const r = await api(`/bookings/${ref_}/pay`, "POST", { key: k, method }); if (r.ok) { const u = new URL(location.href); u.searchParams.delete("tx"); sessionStorage.setItem("aih:" + ref_, u.pathname + u.search); location.assign(r.data.checkoutUrl); } else { setErr(r.message); setBusy(""); } };
  return <div><h2 className="text-2xl">{t.booking.payNow}</h2><div className="mt-4 grid gap-3">{methods.map((m) => { const [n, x] = t.book.methods[m as keyof Dict["book"]["methods"]]; return <button key={m} disabled={!!busy} onClick={() => go(m)} className="border border-sand-300 bg-white px-5 py-4 text-left hover:border-forest-700 disabled:opacity-60"><span className="font-semibold">{busy === m ? t.book.working : n}</span><span className="block text-sm leading-6 text-ink-soft">{x}</span></button>; })}</div>{err && <p role="alert" className="mt-3 text-sm text-terra-dark">{err}</p>}</div>;
}
export const Transfer = ({ ref_, k, method, amount, t }: { ref_: string; k?: string; method: string; amount: string; t: Dict }) => <ApiForm to={`/bookings/${ref_}/transfer`} build={(d) => ({ ...d, key: k, method })} refresh className="mt-5 grid gap-4" label={t.booking.transferTitle}><F name="reference" label={t.booking.transferRef} /><F name="amount" label={`${t.booking.amount} (ETB)`} inputMode="decimal" defaultValue={amount} /><Submit wait={t.book.working}>{t.booking.sent}</Submit></ApiForm>;
export const Ask = ({ ref_, k, kinds, t }: { ref_: string; k?: string; kinds: string[]; t: Dict }) => <ApiForm to={`/bookings/${ref_}/requests`} build={(d) => ({ ...d, key: k })} refresh reset success={t.booking.requestSent} className="grid gap-4" label={t.booking.ask}><F name="kind" label={t.booking.ask} options={kinds.map((x) => ({ id: x, label: t.booking.kinds[x as keyof Dict["booking"]["kinds"]] }))} defaultValue={kinds[0]} /><F name="details" type="area" label={t.booking.details} rows={3} /><Submit wait={t.book.working}>{t.booking.send}</Submit></ApiForm>;
export function Review({ ref_, k, t }: { ref_: string; k?: string; t: Dict }) {
  const [n, set] = useState(5);
  return <ApiForm to={`/bookings/${ref_}/review`} build={(d) => ({ ...d, key: k, rating: n })} refresh className="grid gap-4" label={t.booking.review}><fieldset><legend className="mb-1 text-sm font-medium">{t.booking.rating}</legend><div className="flex">{[1, 2, 3, 4, 5].map((i) => <label key={i} className="cursor-pointer p-1.5"><input type="radio" name="r" className="peer sr-only" checked={n === i} onChange={() => set(i)} aria-label={`${i} / 5`} /><Star className={clsx("text-gold-dark peer-focus-visible:outline-2", i <= n && "fill-gold")} /></label>)}</div></fieldset><F name="title" label={t.booking.reviewTitle} /><F name="body" type="area" label={t.booking.reviewBody} /><Submit wait={t.book.working}>{t.booking.reviewSend}</Submit></ApiForm>;
}
export const FindForm = ({ t }: { t: Dict }) => <ApiForm to="/bookings/find" success={t.booking.findSent} className="grid max-w-lg gap-5" label={t.booking.findTitle}><F name="ref" label={t.booking.reference} placeholder="AIH-" autoCapitalize="characters" /><F name="email" type="email" label={t.book.email} autoComplete="email" /><Submit wait={t.book.working}>{t.booking.find}</Submit></ApiForm>;
