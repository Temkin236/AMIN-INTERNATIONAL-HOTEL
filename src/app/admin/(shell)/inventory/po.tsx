"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiForm, F, Submit } from "@/components/ui/form";
import { toast, useClose } from "@/components/admin/act";
import { D, fmtMoney, sum } from "@/lib/money";
type I = { id: string; name: string; unit: string; cost: string; need: string; supplier: string | null };
const ok = (x: string) => /^\d+(\.\d+)?$/.test(x);
export function PurchaseOrder({ suppliers, items }: { suppliers: { id: string; label: string }[]; items: I[] }) {
  const line = (i?: I) => ({ itemId: i?.id ?? "", qty: i?.need ?? "", unitCost: i?.cost ?? "", expiresOn: "" });
  const [sup, setSup] = useState(suppliers[0]?.id), low = (s: string) => items.filter((i) => i.need && i.supplier === s).map(line), [xs, set] = useState(() => { const l = low(suppliers[0]?.id); return l.length ? l : [line()]; }), close = useClose(), router = useRouter();
  const put = (n: number, k: string, v: string) => set(xs.map((x, i) => (i === n ? { ...x, [k]: v, ...(k === "itemId" ? { unitCost: items.find((z) => z.id === v)?.cost ?? "" } : {}) } : x)));
  return <ApiForm to="/purchase-orders" build={(d) => ({ supplierId: sup, expectedOn: d.expectedOn, note: d.note, lines: xs.filter((x) => x.itemId) })} onDone={(d) => { toast(`${d.number} created`); close(); router.push("/admin/inventory?tab=orders"); router.refresh(); }} className="grid gap-4 sm:grid-cols-2">
    <F name="supplierId" label="Supplier" options={suppliers} value={sup} onChange={(e: any) => { setSup(e.target.value); const l = low(e.target.value); if (l.length) set(l); }} /><F name="expectedOn" label="Expected on" type="date" />
    <div className="col-span-full relative overflow-x-auto"><table className="t min-w-[34rem]"><thead><tr><th>Item</th><th className="n">Quantity</th><th className="n">Unit cost</th><th>Expires</th><th /></tr></thead><tbody>{xs.map((x, i) => <tr key={i}><td className="!px-1"><select aria-label="Item" className="field" value={x.itemId} onChange={(e) => put(i, "itemId", e.target.value)}><option value="">Choose</option>{items.map((z) => <option key={z.id} value={z.id}>{z.name} ({z.unit})</option>)}</select></td><td className="!px-1"><input aria-label="Quantity" inputMode="decimal" className="field text-right" value={x.qty} onChange={(e) => put(i, "qty", e.target.value)} /></td><td className="!px-1"><input aria-label="Unit cost" inputMode="decimal" className="field text-right" value={x.unitCost} onChange={(e) => put(i, "unitCost", e.target.value)} /></td><td className="!px-1"><input aria-label="Expires" type="date" className="field" value={x.expiresOn} onChange={(e) => put(i, "expiresOn", e.target.value)} /></td><td className="!px-1"><button type="button" className="link text-sm" onClick={() => set(xs.filter((_, n) => n !== i))}>Remove</button></td></tr>)}</tbody></table><button type="button" className="link mt-3" onClick={() => set([...xs, line()])}>Add another item</button></div>
    <F name="note" label="Note" className="col-span-full" /><p className="col-span-full flex justify-between text-lg"><span>Total</span><strong>{fmtMoney(sum(xs.filter((x) => ok(x.qty) && ok(x.unitCost)).map((x) => D(x.qty).times(x.unitCost))), "ETB", 2)}</strong></p>
    <Submit className="btn-gold justify-self-start">Create order</Submit></ApiForm>;
}
