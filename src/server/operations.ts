import { sql, tx, type Tx } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { audit, type Actor } from "./audit";
import { notifyStaff } from "./notify";
import { loadSettings } from "./settings";
import { recordManualPayment } from "./payments";
import { breakdown, D, round2, sum } from "@/lib/money";
import { addDays, today } from "@/lib/dates";

// ───────────── housekeeping
export async function setRoomStatus(roomId: string, status: string, actor: Actor) {
  const [r] = await sql`update rooms set housekeeping = ${status}, updated_at = now() where id = ${roomId} returning number`;
  if (!r) throw notFound("Room");
  await audit(actor, "room_status", "room", roomId, { status });
  if (status === "clean" || status === "inspected") await notifyStaff("frontdesk.use", "room_ready", `Room ${r.number} is ready`, "", "/admin/frontdesk");
}
export async function updateTask(id: string, status: string, notes: string | undefined, actor: Actor, onlyEmployee: string | null) {
  await tx(async (t) => {
    const [k] = await t`select h.*, r.number from housekeeping_tasks h join rooms r on r.id = h.room_id where h.id = ${id} for update of h`;
    if (!k) throw notFound("Task");
    if (onlyEmployee !== null && k.assigned_to !== onlyEmployee) throw conflict("not_yours", "This task is assigned to someone else.");
    if (["inspected", "cancelled"].includes(k.status)) throw conflict("closed", "This task is already closed.");
    if (status === "inspected" && k.status !== "done") throw conflict("not_done", "Cleaning has to be finished before inspection.");
    await t`update housekeeping_tasks set status = ${status}, notes = ${notes ?? k.notes}, started_at = case when ${status} = 'in_progress' then coalesce(started_at, now()) else started_at end, completed_at = case when ${status} = 'done' then now() else completed_at end where id = ${id}`;
    const next = { in_progress: "in_progress", done: "clean", inspected: "inspected" }[status];
    if (next) await t`update rooms set housekeeping = ${next}, updated_at = now() where id = ${k.room_id} and housekeeping not in ('maintenance','out_of_service')`;
    await audit(actor, `task_${status}`, "room", k.room_id, { task: id, kind: k.kind }, t);
    if (status === "done") await notifyStaff("frontdesk.use", "room_ready", `Room ${k.number} is ready`, `Cleaned by ${actor.label}`, "/admin/frontdesk", t);
  });
}
export async function reportMaintenance(i: { roomId?: string | null; area?: string; title: string; description?: string; priority: string; scheduledFor?: string | null; closeRoomDays?: number }, actor: Actor) {
  return tx(async (t) => {
    let block: string | null = null;
    if (i.roomId && i.closeRoomDays) {
      const from = i.scheduledFor ?? today();
      // Raises an overlap error if a guest already holds the room, so nobody is silently displaced.
      [{ id: block }] = await t`insert into room_blocks (room_id, starts_on, ends_on, reason, created_by) values (${i.roomId}, ${from}, ${addDays(from, i.closeRoomDays)}, ${i.title}, ${actor.id}) returning id` as any;
      if (from === today()) await t`update rooms set housekeeping = 'maintenance', updated_at = now() where id = ${i.roomId}`;
    }
    const [m] = await t`insert into maintenance_requests (room_id, area, title, description, priority, status, scheduled_for, block_id, reported_by) values (${i.roomId ?? null}, ${i.area ?? ""}, ${i.title}, ${i.description ?? ""}, ${i.priority}, ${i.scheduledFor ? "scheduled" : "open"}, ${i.scheduledFor ?? null}, ${block}, ${actor.id}) returning id`;
    await audit(actor, "report", "maintenance", m.id, i, t);
    await notifyStaff("maintenance.manage", "maintenance", `Maintenance: ${i.title}`, i.description ?? "", "/admin/maintenance", t);
    return m;
  });
}
export async function resolveMaintenance(id: string, status: "in_progress" | "resolved" | "cancelled", cost: string | undefined, actor: Actor) {
  await tx(async (t) => {
    const [m] = await t`select * from maintenance_requests where id = ${id} for update`;
    if (!m || ["resolved", "cancelled"].includes(m.status)) throw conflict("closed", "This request is already closed.");
    await t`update maintenance_requests set status = ${status}, cost = coalesce(${cost ?? null}, cost), resolved_at = ${status === "in_progress" ? null : t`now()`} where id = ${id}`;
    if (status !== "in_progress") {
      if (m.block_id) await t`update room_blocks set active = false where id = ${m.block_id}`;
      if (m.room_id) {
        const changed = await t`update rooms set housekeeping = 'dirty', updated_at = now() where id = ${m.room_id} and housekeeping = 'maintenance' returning id`;
        if (changed.length) await t`insert into housekeeping_tasks (room_id, kind, priority, notes) values (${m.room_id}, 'deep_clean', 'high', 'After maintenance')`;
      }
    }
    await audit(actor, `maintenance_${status}`, "maintenance", id, { cost }, t);
  });
}

// ───────────── inventory
export async function moveStock(i: { itemId: string; kind: "receive" | "use" | "waste" | "adjust" | "sale" | "return"; qty: string; note?: string; expiresOn?: string | null; purchaseOrderId?: string | null; orderId?: string | null }, actor: Actor, t0?: Tx) {
  const run = async (t: Tx) => {
    const [item] = await t`select * from inventory_items where id = ${i.itemId} for update`;
    if (!item) throw notFound("Stock item");
    const sign = i.kind === "adjust" ? 1 : ["receive", "return"].includes(i.kind) ? 1 : -1;
    const delta = i.kind === "adjust" ? D(i.qty) : D(i.qty).abs().times(sign);
    if (delta.isZero()) throw invalid("Enter a quantity.", { qty: "Enter a quantity." });
    const after = D(item.on_hand).plus(delta);
    if (after.isNegative()) throw conflict("no_stock", `Only ${D(item.on_hand).toString()} ${item.unit} of ${item.name} in stock.`);
    await t`update inventory_items set on_hand = ${after.toFixed(3)} where id = ${item.id}`;
    if (delta.isPositive()) await t`insert into inventory_batches (item_id, remaining, expires_on) values (${item.id}, ${delta.toFixed(3)}, ${i.expiresOn ?? null})`;
    else {
      // First to expire, first out.
      let need = delta.abs();
      for (const b of await t`select id, remaining from inventory_batches where item_id = ${item.id} and remaining > 0 order by expires_on nulls last, received_at for update`) {
        if (need.isZero()) break;
        const take = need.lt(b.remaining) ? need : D(b.remaining);
        await t`update inventory_batches set remaining = remaining - ${take.toFixed(3)} where id = ${b.id}`;
        need = need.minus(take);
      }
    }
    await t`insert into inventory_movements (item_id, kind, qty, balance_after, note, purchase_order_id, order_id, by_user) values (${item.id}, ${i.kind}, ${delta.toFixed(3)}, ${after.toFixed(3)}, ${i.note ?? ""}, ${i.purchaseOrderId ?? null}, ${i.orderId ?? null}, ${actor.id})`;
    if (after.lte(item.reorder_level) && D(item.on_hand).gt(item.reorder_level)) await notifyStaff("inventory.manage", "low_stock", `Low stock: ${item.name}`, `${after.toString()} ${item.unit} left`, "/admin/inventory", t);
    return { onHand: after.toFixed(3) };
  };
  return t0 ? run(t0) : tx(run);
}
export async function createPurchaseOrder(i: { supplierId: string; expectedOn?: string | null; note?: string; lines: { itemId: string; qty: string; unitCost: string; expiresOn?: string | null }[] }, actor: Actor) {
  return tx(async (t) => {
    const [{ n }] = await t`select nextval('po_seq') as n`;
    const total = round2(sum(i.lines.map((l) => D(l.qty).times(l.unitCost))));
    const [po] = await t`insert into purchase_orders (number, supplier_id, status, expected_on, note, total, created_by) values (${"PO-" + String(n).padStart(4, "0")}, ${i.supplierId}, 'ordered', ${i.expectedOn ?? null}, ${i.note ?? ""}, ${total}, ${actor.id}) returning id, number`;
    for (const l of i.lines) await t`insert into purchase_order_items (purchase_order_id, item_id, qty, unit_cost, expires_on) values (${po.id}, ${l.itemId}, ${l.qty}, ${l.unitCost}, ${l.expiresOn ?? null})`;
    await audit(actor, "create", "purchase_order", po.id, { total }, t);
    return po;
  });
}
export async function receivePurchaseOrder(id: string, actor: Actor) {
  await tx(async (t) => {
    const [po] = await t`select * from purchase_orders where id = ${id} for update`;
    if (!po || po.status !== "ordered") throw conflict("not_open", "Only an open order can be received.");
    for (const l of await t`select * from purchase_order_items where purchase_order_id = ${id}`) {
      await moveStock({ itemId: l.item_id, kind: "receive", qty: l.qty, note: po.number, expiresOn: l.expires_on, purchaseOrderId: id }, actor, t);
      await t`update inventory_items set unit_cost = ${l.unit_cost} where id = ${l.item_id}`;
    }
    await t`update purchase_orders set status = 'received', received_at = now() where id = ${id}`;
    await audit(actor, "receive", "purchase_order", id, {}, t);
  });
}

// ───────────── restaurant
type Line = { menuItemId: string; qty: number; note?: string };
async function retotal(t: Tx, orderId: string) {
  const s = await loadSettings(t);
  const lines = await t`select qty, unit_price from restaurant_order_items where order_id = ${orderId} and status <> 'cancelled'`;
  const b = breakdown(sum(lines.map((l) => D(l.unit_price).times(l.qty))), 0, s.billing);
  await t`update restaurant_orders set subtotal = ${b.subtotal}, service_charge = ${b.service}, tax = ${b.tax}, total = ${b.total} where id = ${orderId}`;
  return b;
}
const OPEN = ["open", "in_kitchen", "ready", "served"];
export async function saveOrder(i: { orderId?: string; type: "dine_in" | "takeaway" | "room_service"; tableId?: string | null; reservationId?: string | null; note?: string; lines: Line[] }, actor: Actor) {
  if (!i.lines.length) throw invalid("Add at least one item.");
  return tx(async (t) => {
    let id = i.orderId;
    if (id) { const [o] = await t`select status from restaurant_orders where id = ${id} for update`; if (!o || !OPEN.includes(o.status)) throw conflict("closed", "This order is closed."); }
    else {
      if (i.type === "room_service") { const [r] = await t`select status from reservations where id = ${i.reservationId ?? null}`; if (r?.status !== "checked_in") throw invalid("Room service needs a guest who is checked in.", { reservationId: "Choose a guest in the hotel." }); }
      [{ id }] = await t`insert into restaurant_orders (type, table_id, reservation_id, note, opened_by) values (${i.type}, ${i.tableId ?? null}, ${i.reservationId ?? null}, ${i.note ?? ""}, ${actor.id}) returning id` as any;
    }
    for (const l of i.lines) {
      const [m] = await t`select name->>'en' as name, price, station, is_available from menu_items where id = ${l.menuItemId}`;
      if (!m?.is_available) throw conflict("unavailable", `${m?.name ?? "That item"} is not available right now.`);
      await t`insert into restaurant_order_items (order_id, menu_item_id, name, qty, unit_price, station, note, sent_at) values (${id!}, ${l.menuItemId}, ${m.name}, ${l.qty}, ${m.price}, ${m.station}, ${l.note ?? ""}, now())`;
    }
    await t`update restaurant_orders set status = 'in_kitchen' where id = ${id!}`;
    const b = await retotal(t, id!);
    await audit(actor, "order", "restaurant_order", id!, { items: i.lines.length, total: b.total }, t);
    const [o] = await t`select id, number, total from restaurant_orders where id = ${id!}`;
    return o;
  });
}
export async function setItemStatus(itemId: string, status: "preparing" | "ready" | "served" | "cancelled", actor: Actor) {
  await tx(async (t) => {
    const [x] = await t`select i.order_id, o.status as order_status from restaurant_order_items i join restaurant_orders o on o.id = i.order_id where i.id = ${itemId} for update of o`;
    if (!x || !OPEN.includes(x.order_status)) throw conflict("closed", "This order is closed.");
    await t`update restaurant_order_items set status = ${status} where id = ${itemId}`;
    if (status === "cancelled") await retotal(t, x.order_id);
    const [c] = await t`select count(*) filter (where status in ('new','preparing'))::int as cooking, count(*) filter (where status = 'ready')::int as ready, count(*) filter (where status <> 'cancelled')::int as live from restaurant_order_items where order_id = ${x.order_id}`;
    await t`update restaurant_orders set status = ${c.live === 0 ? "cancelled" : c.cooking ? "in_kitchen" : c.ready ? "ready" : "served"}, closed_at = ${c.live === 0 ? t`now()` : null} where id = ${x.order_id}`;
    if (status === "cancelled") await audit(actor, "cancel_item", "restaurant_order", x.order_id, { itemId }, t);
  });
}
/** Settles an order: money now, or onto the folio of a guest who is in the hotel. Recipes draw down stock here. */
export async function closeOrder(orderId: string, i: { how: "pay" | "charge_room"; method?: string; currency?: string; reservationId?: string }, actor: Actor) {
  await tx(async (t) => {
    const [o] = await t`select * from restaurant_orders where id = ${orderId} for update`;
    if (!o || !OPEN.includes(o.status)) throw conflict("closed", "This order is already closed.");
    if (D(o.total).lte(0)) throw conflict("empty", "This order has nothing to pay.");
    if (i.how === "charge_room") {
      const rid = i.reservationId ?? o.reservation_id;
      const [r] = await t`select id, status from reservations where id = ${rid ?? null} for update`;
      if (r?.status !== "checked_in") throw conflict("not_in_house", "Only a guest who is checked in can sign to the room.");
      await t`insert into folio_charges (reservation_id, kind, description, net, service_charge, tax, total, order_id, posted_by) values (${r.id}, 'restaurant', ${"Restaurant order #" + o.number}, ${o.subtotal}, ${o.service_charge}, ${o.tax}, ${o.total}, ${o.id}, ${actor.id})`;
      await t`update restaurant_orders set status = 'charged', reservation_id = ${r.id}, closed_at = now() where id = ${orderId}`;
    } else {
      await recordManualPayment({ orderId, method: i.method ?? "cash", amount: o.total, currency: "ETB", succeeded: true }, actor, t);
      await t`update restaurant_orders set status = 'paid', closed_at = now() where id = ${orderId}`;
    }
    const use = await t`select r.inventory_item_id as id, sum(r.qty * i.qty) as qty, max(s.on_hand) as on_hand from restaurant_order_items i join recipe_items r on r.menu_item_id = i.menu_item_id join inventory_items s on s.id = r.inventory_item_id where i.order_id = ${orderId} and i.status <> 'cancelled' group by 1`;
    for (const u of use) {
      const q = D(u.qty).gt(u.on_hand) ? D(u.on_hand) : D(u.qty); // a stock count that lags must never block a guest from paying
      if (q.gt(0)) await moveStock({ itemId: u.id, kind: "sale", qty: q.toFixed(3), orderId, note: `Order #${o.number}` }, actor, t);
    }
    await audit(actor, i.how, "restaurant_order", orderId, { total: o.total }, t);
  });
}

// ───────────── cash day
export async function cashDay(date: string, t: Tx = sql) {
  const [r] = await t`select
    coalesce((select counted from cash_reconciliations where business_date < ${date} order by business_date desc limit 1), 0) as opening,
    coalesce((select sum(amount_etb) from payments where method='cash' and status='succeeded' and paid_at::date = ${date}), 0) as payments,
    coalesce((select sum(amount) from other_income where paid_to='cash' and received_on = ${date}), 0) as income,
    coalesce((select sum(amount) from expenses where paid_from='cash' and voided_at is null and spent_on = ${date}), 0) as expenses,
    coalesce((select sum(f.amount_etb) from refunds f join payments p on p.id=f.payment_id where p.method='cash' and f.status='completed' and f.completed_at::date = ${date}), 0) as refunds`;
  return { ...(r as { opening: string; payments: string; income: string; expenses: string; refunds: string }), expected: round2(D(r.opening).plus(r.payments).plus(r.income).minus(r.expenses).minus(r.refunds)) };
}
export async function closeCashDay(date: string, counted: string, note: string, actor: Actor) {
  if (date > today()) throw invalid("That day has not happened yet.");
  return tx(async (t) => {
    const c = await cashDay(date, t);
    if (!D(c.expected).eq(counted) && !note.trim()) throw invalid("Explain the difference before closing.", { note: "Required when the count does not match." });
    const [r] = await t`insert into cash_reconciliations (business_date, opening, expected, counted, note, closed_by) values (${date}, ${c.opening}, ${c.expected}, ${counted}, ${note}, ${actor.id}) returning difference`;
    await audit(actor, "close_cash_day", "finance", date, { expected: c.expected, counted, difference: r.difference }, t);
    return r;
  });
}
