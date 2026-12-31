"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiForm, Submit } from "@/components/ui/form";
import { toast, useClose } from "@/components/admin/act";
export function Recipe({ id, start, stock }: { id: string; start: { itemId: string; qty: string }[]; stock: { id: string; label: string }[] }) {
  const [xs, set] = useState(start.length ? start : [{ itemId: "", qty: "" }]), close = useClose(), r = useRouter(), put = (n: number, v: object) => set(xs.map((x, i) => (i === n ? { ...x, ...v } : x)));
  return <ApiForm to={`/menu-items/${id}/recipe`} build={() => ({ lines: xs.filter((x) => x.itemId && x.qty) })} onDone={() => { toast("Recipe saved"); close(); r.refresh(); }} className="grid gap-3">{xs.map((x, i) => <div key={i} className="flex gap-2"><select aria-label="Ingredient" className="field" value={x.itemId} onChange={(e) => put(i, { itemId: e.target.value })}><option value="">Choose an ingredient</option>{stock.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select><input aria-label="Quantity" inputMode="decimal" className="field !w-28 text-right" value={x.qty} onChange={(e) => put(i, { qty: e.target.value })} /><button type="button" className="link text-sm" onClick={() => set(xs.filter((_, n) => n !== i))}>Remove</button></div>)}<button type="button" className="link justify-self-start" onClick={() => set([...xs, { itemId: "", qty: "" }])}>Add an ingredient</button><Submit className="btn-forest btn-sm justify-self-start">Save recipe</Submit></ApiForm>;
}
