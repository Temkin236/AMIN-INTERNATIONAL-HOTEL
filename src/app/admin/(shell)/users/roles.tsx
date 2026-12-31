"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/components/ui/form";
import { toast } from "@/components/admin/act";
type R = { id: string; label: string; description: string; permissions: string[]; n: number };
export function Roles({ roles, permissions }: { roles: R[]; permissions: Record<string, string> }) {
  const [on, setOn] = useState(roles[0].id), r = roles.find((x) => x.id === on)!, [mine, setMine] = useState(r.permissions), router = useRouter(), locked = on === "super_admin", areas = Object.entries(permissions).reduce<Record<string, [string, string][]>>((a, [k, v]) => ({ ...a, [k.split(".")[0]]: [...(a[k.split(".")[0]] ?? []), [k, v]] }), {});
  const dirty = [...mine].sort().join() !== [...r.permissions].sort().join();
  return <div className="grid gap-6 lg:grid-cols-[18rem_1fr]"><ul className="h-fit border border-(--color-line) bg-white">{roles.map((x) => <li key={x.id} className="border-b border-(--color-line) last:border-0"><button aria-pressed={on === x.id} onClick={() => { setOn(x.id); setMine(x.permissions); }} className={clsx("block w-full px-5 py-3 text-left", on === x.id && "bg-forest-100")}><span className="font-semibold">{x.label}</span><span className="block text-sm text-ink-soft">{x.description}. {x.n} login{x.n === 1 ? "" : "s"}</span></button></li>)}</ul>
    <section className="border border-(--color-line) bg-white p-6"><h2 className="text-2xl">{r.label}</h2><p className="mb-5 mt-1 text-ink-soft">{locked ? "This role always keeps every permission." : "Changes apply the next time each person opens a page."}</p><div className="grid gap-x-10 gap-y-6 md:grid-cols-2">{Object.entries(areas).map(([a, xs]) => <fieldset key={a}><legend className="mb-1 font-semibold capitalize">{a === "frontdesk" ? "Front desk" : a}</legend>{xs.map(([k, label]) => <label key={k} className="flex items-start gap-3 py-1"><input type="checkbox" className="mt-1 size-4 accent-forest-700" disabled={locked} checked={mine.includes(k)} onChange={(e) => setMine(e.target.checked ? [...mine, k] : mine.filter((x) => x !== k))} />{label}</label>)}</fieldset>)}</div>
      {!locked && <button className="btn btn-forest btn-sm mt-7" disabled={!dirty} onClick={async () => { const q = await api(`/roles/${on}`, "PATCH", { permissions: mine }); toast(q.ok ? "Role saved" : q.message, !q.ok); router.refresh(); }}>Save role</button>}</section></div>;
}
