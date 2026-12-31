"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { X } from "lucide-react";
import { api, ApiForm, F, Submit } from "@/components/ui/form";

export const toast = (text: string, bad = false) => window.dispatchEvent(new CustomEvent("toast", { detail: { text, bad } }));
export function Toaster() {
  const [xs, set] = useState<{ id: number; text: string; bad: boolean }[]>([]);
  useEffect(() => { let n = 0; const on = (e: Event) => { const id = ++n, d = (e as CustomEvent).detail; set((v) => [...v.slice(-2), { id, ...d }]); setTimeout(() => set((v) => v.filter((x) => x.id !== id)), d.bad ? 9000 : 4000); }; window.addEventListener("toast", on); return () => window.removeEventListener("toast", on); }, []);
  return <div role="status" aria-live="polite" className="no-print fixed bottom-5 right-5 z-[60] grid max-w-sm gap-2">{xs.map((x) => <p key={x.id} className={clsx("border-l-4 px-5 py-3.5 text-ivory shadow-lg", x.bad ? "border-gold bg-terra-dark" : "border-gold bg-forest-900")}>{x.text}</p>)}</div>;
}
const Close = createContext<() => void>(() => {});
export const useClose = () => useContext(Close);
export function Modal({ label, title, children, className = "btn btn-line btn-sm", wide, aria }: { label: ReactNode; title: string; children: ReactNode; className?: string; wide?: boolean; aria?: string }) {
  const ref = useRef<HTMLDialogElement>(null), [open, setOpen] = useState(false), close = () => ref.current?.close();
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  return <><button type="button" className={className} aria-label={aria} onClick={() => setOpen(true)}>{label}</button>
    {open && <dialog ref={ref} aria-label={title} onClose={() => setOpen(false)} className={clsx("adm m-auto max-h-[92svh] w-[calc(100%-1.5rem)] overflow-y-auto text-left text-ink", wide ? "max-w-3xl" : "max-w-lg")}><div className="sticky top-0 z-10 flex items-center justify-between border-b border-(--color-line) bg-white px-6 py-4"><h2 className="text-2xl">{title}</h2><button type="button" onClick={close} aria-label="Close" className="grid size-10 place-items-center"><X size={20} /></button></div><div className="p-6"><Close.Provider value={close}>{children}</Close.Provider></div></dialog>}</>;
}
export type FieldSpec = { name: string; label: string; type?: string; options?: readonly (string | { id: string | number; label: string })[]; blank?: string; help?: string; defaultValue?: any; full?: boolean; rows?: number; placeholder?: string; min?: string | number; max?: string | number; inputMode?: "decimal" | "numeric" };
/** A form described as data, so server pages can place one anywhere. */
export function AForm({ to, method, fixed, fields, submit = "Save", ok = "Saved", cols, danger, reset }: { to: string; method?: string; fixed?: Record<string, unknown>; fields: FieldSpec[]; submit?: string; ok?: string; cols?: boolean; danger?: boolean; reset?: boolean }) {
  const close = useClose(), router = useRouter(), [secret, setSecret] = useState<string | null>(null);
  if (secret) return <div><p className="leading-7">Give this one-time password to the person in private. It is shown only now, and they will be asked to change it.</p><p className="mt-4 select-all border border-gold bg-white px-4 py-3 font-mono text-lg">{secret}</p><button className="btn btn-forest mt-5" onClick={() => { router.refresh(); close(); }}>I have noted it</button></div>;
  return <ApiForm to={to} method={method} build={(d) => ({ ...d, ...fixed })} reset={reset} onDone={(d) => { if (d?.temporaryPassword) return setSecret(d.temporaryPassword); toast(ok); close(); router.refresh(); }} className={clsx("grid gap-4", cols && "sm:grid-cols-2")}>
    {fields.map(({ full, ...f }) => <F key={f.name} {...f} className={full || f.type === "area" || f.type === "check" ? "col-span-full" : undefined} />)}
    <Submit className={clsx("btn-forest btn-sm justify-self-start", danger && "!bg-terra-dark")}>{submit}</Submit>
  </ApiForm>;
}
export const FormModal = ({ label, title, intro, className, wide, ...form }: Parameters<typeof AForm>[0] & { label: ReactNode; title: string; intro?: ReactNode; className?: string; wide?: boolean }) => <Modal label={label} title={title} className={className} wide={wide}>{intro && <p className="mb-5 leading-6 text-ink-soft">{intro}</p>}<AForm {...form} /></Modal>;
/** One press, one request. `sure` asks first. */
export function Act({ to, method = "POST", body, children, ok = "Done", sure, className = "btn btn-line btn-sm", go }: { to: string; method?: string; body?: unknown; children: ReactNode; ok?: string; sure?: string; className?: string; go?: string }) {
  const [busy, setBusy] = useState(false), router = useRouter();
  const run = async (close?: () => void) => { setBusy(true); const r = await api(to, method, body); setBusy(false); if (!r.ok) return toast(Object.values(r.fields)[0] ?? r.message, true); toast(ok); close?.(); if (go) router.push(go); router.refresh(); };
  if (!sure) return <button type="button" disabled={busy} onClick={() => run()} className={className}>{children}</button>;
  return <Modal label={children} title="Are you sure?" className={className}><p className="leading-7">{sure}</p><Sure busy={busy} run={run}>{children}</Sure></Modal>;
}
function Sure({ busy, run, children }: { busy: boolean; run: (c: () => void) => void; children: ReactNode }) { const close = useClose(); return <div className="mt-6 flex gap-3"><button className="btn btn-forest btn-sm" disabled={busy} onClick={() => run(close)}>{children}</button><button className="btn btn-line btn-sm" onClick={close}>Go back</button></div>; }
/** A select that saves as soon as it changes. */
export function Pick({ to, method = "POST", name, value, options, label, fixed, blank }: { to: string; method?: string; name: string; value: string; options: readonly { id: string | number; label: string }[]; label: string; fixed?: object; blank?: string }) {
  const [v, set] = useState(value), router = useRouter();
  useEffect(() => set(value), [value]);
  return <select aria-label={label} value={v} className="field !min-h-10 !w-auto max-w-48 !py-1.5 text-sm" onChange={async (e) => { const n = e.target.value, old = v; set(n); const r = await api(to, method, { [name]: n, ...fixed }); if (r.ok) { toast("Saved"); router.refresh(); } else { set(old); toast(r.message, true); } }}>{blank !== undefined && <option value="">{blank}</option>}{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>;
}
export function AutoRefresh({ seconds }: { seconds: number }) { const r = useRouter(); useEffect(() => { const h = setInterval(() => { if (!document.hidden && !document.querySelector("dialog[open]")) r.refresh(); }, seconds * 1000); return () => clearInterval(h); }, [r, seconds]); return null; }
