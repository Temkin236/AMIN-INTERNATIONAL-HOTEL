import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { Page } from "@/components/admin/ui";
import { AutoRefresh } from "@/components/admin/act";
import { today } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { Till } from "./till";
export const metadata = { title: "Till" };
export default async function Restaurant() {
  const u = await gate("restaurant.order"), charge = u.can("restaurant.charge");
  const [cats, items, tables, orders, lines, inHouse, [sum]] = await Promise.all([sql`select id, name->>'en' as name from menu_categories where is_active order by sort`, sql`select id, category_id, name->>'en' as name, price, is_available, is_fasting from menu_items order by sort, name->>'en'`, sql`select id, name, area from restaurant_tables where is_active order by name`,
    sql`select o.id, o.number, o.type, o.status, o.total, o.subtotal, o.service_charge, o.tax, o.opened_at, o.table_id, t.name as table_name, (select string_agg(rm.number, ', ') from reservation_rooms rr join rooms rm on rm.id = rr.room_id where rr.reservation_id = o.reservation_id and rr.active) as room, o.reservation_id from restaurant_orders o left join restaurant_tables t on t.id = o.table_id where o.status in ('open','in_kitchen','ready','served') order by o.opened_at`,
    sql`select i.id, i.order_id, i.name, i.qty, i.unit_price, i.status, i.note from restaurant_order_items i join restaurant_orders o on o.id = i.order_id where o.status in ('open','in_kitchen','ready','served') order by i.sent_at`,
    charge ? sql`select r.id, string_agg(rm.number, ', ') || ', ' || g.full_name as label from reservations r join guests g on g.id = r.guest_id join reservation_rooms rr on rr.reservation_id = r.id and rr.active join rooms rm on rm.id = rr.room_id where r.status = 'checked_in' group by r.id, g.full_name order by 2` : [],
    sql`select coalesce(sum(total), 0)::text as total, count(*)::int as n from restaurant_orders where status in ('paid','charged') and closed_at::date = ${today()}`]);
  return <Page title="Till" intro={`${sum.n} orders closed today${u.can("restaurant.manage") ? `, ${fmtMoney(sum.total)}` : ""}`}><AutoRefresh seconds={30} /><Till cats={cats as any} items={items as any} tables={tables as any} orders={orders.map((o) => ({ ...o, opened_at: o.opened_at.toISOString() })) as any} lines={lines as any} guests={inHouse as any} charge={charge} /></Page>;
}
