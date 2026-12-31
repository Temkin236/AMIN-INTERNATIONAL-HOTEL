"use client";
import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { words } from "@/lib/words";

export type Result<T = any> = { ok: true; data: T } | { ok: false; status: number; error: string; message: string; fields: Record<string, string> };
export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  try {
    const form = body instanceof FormData;
    const r = await fetch("/api/v1" + path, { method, headers: body && !form ? { "content-type": "application/json" } : undefined, body: body === undefined ? undefined : form ? body : JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data } : { ok: false, status: r.status, error: data.error ?? "server", message: data.message ?? "Something went wrong. Please try again.", fields: data.fields ?? {} };
  } catch { return { ok: false, status: 0, error: "offline", message: "No connection. Check your internet and try again.", fields: {} }; }
}

const Ctx = createContext<{ errors: Record<string, string>; busy: boolean; clear: (k: string) => void }>({ errors: {}, busy: false, clear: () => {} });
export const useForm = () => useContext(Ctx);

/** Sends its fields as JSON, shows each server message beside the field it belongs to, and keeps what was typed. */
export function ApiForm({ to, method = "POST", build, onDone, refresh, success, reset, children, className, label }: { to: string | ((d: Record<string, any>) => string); method?: string; build?: (d: Record<string, any>, form: FormData) => unknown; onDone?: (data: any) => void; refresh?: boolean; success?: ReactNode; reset?: boolean; children: ReactNode; className?: string; label?: string }) {
  const [errors, setErrors] = useState<Record<string, string>>({}), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const router = useRouter(), ref = useRef<HTMLFormElement>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    const form = new FormData(ref.current!), d: Record<string, any> = {};
    for (const [k, v] of form) d[k] = v;
    ref.current!.querySelectorAll<HTMLInputElement>("input[type=checkbox][name]").forEach((c) => { if (!c.dataset.many) d[c.name] = c.checked; else d[c.name] = form.getAll(c.name); });
    setBusy(true); setMsg(null); setErrors({}); setDone(false);
    const r = await api(typeof to === "function" ? to(d) : to, method, build ? build(d, form) : d);
    setBusy(false);
    if (!r.ok) {
      setErrors(r.fields); setMsg(r.message);
      const first = Object.keys(r.fields).map((k) => ref.current?.querySelector<HTMLElement>(`[name="${CSS.escape(k)}"]`)).find(Boolean); first?.focus();
      return;
    }
    setDone(true); if (reset) ref.current?.reset(); onDone?.(r.data); if (refresh) router.refresh();
  };
  return <form ref={ref} onSubmit={submit} noValidate className={className} aria-label={label}>
    <Ctx.Provider value={{ errors, busy, clear: (k) => errors[k] && setErrors(({ [k]: _, ...x }) => x) }}>{children}</Ctx.Provider>
    <div role="status" aria-live="polite" className="col-span-full empty:hidden">
      {msg && <p className="border-l-2 border-terra bg-terra/10 px-4 py-3 text-sm text-terra-dark">{msg}</p>}
      {done && success && <p className="border-l-2 border-forest-600 bg-forest-100 px-4 py-3 text-sm text-forest-900">{success}</p>}
    </div>
  </form>;
}

type FP = { name: string; label: string; type?: string; options?: readonly (string | { id: string | number; label: string })[]; help?: ReactNode; className?: string; defaultValue?: any; required?: boolean; rows?: number; blank?: string; dark?: boolean; children?: ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type" | "className" | "defaultValue">;
export function F({ name, label, type = "text", options, help, className, defaultValue, required, rows = 4, blank, dark, children, ...rest }: FP) {
  const { errors, clear } = useForm(), id = useId(), err = errors[name];
  const p = { id, name, required, "aria-invalid": err ? true : undefined, "aria-describedby": err || help ? id + "h" : undefined, className: "field", onInput: () => clear(name) };
  if (type === "check") return <div className={className}><label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" name={name} id={id} defaultChecked={!!defaultValue} className="mt-1 size-4 shrink-0 accent-forest-700" onChange={() => clear(name)} {...(rest as any)} /><span>{label}{children}</span></label>{err && <p className="mt-1 text-sm text-terra-dark">{err}</p>}</div>;
  return <div className={className}>
    <label htmlFor={id} className={clsx("mb-1.5 block text-sm font-medium", dark && "text-ivory")}>{label}</label>
    {type === "area" ? <textarea {...p} rows={rows} defaultValue={defaultValue ?? ""} maxLength={rest.maxLength} placeholder={rest.placeholder} />
      : options ? <select {...p} {...(rest.value === undefined ? { defaultValue: defaultValue ?? "" } : {})} onChange={rest.onChange as any} value={rest.value as any}>{blank !== undefined && <option value="">{blank}</option>}{options.map((o) => typeof o === "string" ? <option key={o} value={o}>{words(o)}</option> : <option key={o.id} value={o.id}>{o.label}</option>)}</select>
      : <input {...p} type={type} {...(rest.value === undefined ? { defaultValue: defaultValue ?? "" } : {})} {...rest} />}
    {(err || help) && <p id={id + "h"} className={clsx("mt-1 text-sm", err ? "text-terra-dark" : dark ? "text-ivory/70" : "text-ink-soft")}>{err || help}</p>}
  </div>;
}
export function Submit({ children, className, busy: b, wait }: { children: ReactNode; className?: string; busy?: boolean; wait?: string }) {
  const { busy } = useForm();
  return <button type="submit" disabled={busy || b} className={clsx("btn", className ?? "btn-forest")}>{busy && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}{busy && wait ? wait : children}</button>;
}
