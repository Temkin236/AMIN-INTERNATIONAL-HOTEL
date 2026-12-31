import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { D, fmtMoney } from "@/lib/money";
import { Page, Panel, Table, Tabs } from "@/components/admin/ui";
import { Modal } from "@/components/admin/act";
import { siblings } from "../manage/tabs";
import { Recipe } from "./form";
export const metadata = { title: "Recipes" };
export default async function Recipes() {
  const u = await gate("restaurant.manage");
  const [dishes, lines, stock, sold] = await Promise.all([sql`select id, name->>'en' as name, price from menu_items order by name->>'en'`, sql`select r.menu_item_id, r.inventory_item_id as "itemId", trim_scale(r.qty)::text as qty, i.name, i.unit, i.unit_cost from recipe_items r join inventory_items i on i.id = r.inventory_item_id`, sql`select id, name || ' (' || unit || ')' as label from inventory_items where is_active order by name`, sql`select menu_item_id, sum(qty)::int as n, sum(qty * unit_price) as total from restaurant_order_items i join restaurant_orders o on o.id = i.order_id where o.status in ('paid','charged') and i.status <> 'cancelled' and o.closed_at > now() - interval '30 days' group by 1`]);
  const rows = dishes.map((d) => { const ls = lines.filter((l) => l.menu_item_id === d.id), cost = ls.reduce((a, l) => a.plus(D(l.qty).times(l.unit_cost)), D(0)), s = sold.find((x) => x.menu_item_id === d.id); return { ...d, ls, cost, n: s?.n ?? 0, total: s?.total ?? "0" } as any; }).sort((a, b) => b.n - a.n);
  return <Page title="Recipes and sales" intro="Tell the system what one portion uses. Stock then goes down by itself when an order is paid."><Tabs items={siblings("Restaurant", u.can)} on="/admin/recipes" /><Panel flush><Table n={rows.length} empty="Add dishes to the menu first." head={["Dish", "One portion uses", ["Price", "n"], ["Ingredient cost", "n"], ["Sold, 30 days", "n"], ["Sales", "n"], ""]}>{rows.map((r) => <tr key={r.id}><td className="font-medium">{r.name}</td><td className="text-sm">{r.ls.map((l: any) => `${l.name} ${l.qty} ${l.unit}`).join(", ") || <span className="text-ink-soft">Not set</span>}</td><td className="n">{fmtMoney(r.price)}</td><td className="n">{r.ls.length ? `${fmtMoney(r.cost)} (${D(r.price).gt(0) ? r.cost.div(r.price).times(100).toFixed(0) : 0}%)` : ""}</td><td className="n">{r.n}</td><td className="n">{fmtMoney(r.total)}</td><td className="text-right"><Modal label="Recipe" title={r.name}><Recipe id={r.id} start={r.ls.map((l: any) => ({ itemId: l.itemId, qty: l.qty }))} stock={stock as any} /></Modal></td></tr>)}</Table></Panel></Page>;
}
