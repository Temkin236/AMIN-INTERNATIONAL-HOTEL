import { sql, tx, type Json, type Tx } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { audit, type Actor } from "./audit";
import { lockReservation } from "./booking";
import { balanceOf } from "./payments";
import { notifyStaff, queueGuest } from "./notify";
import { loadSettings } from "./settings";
import { breakdown, D, round2 } from "@/lib/money";
import { today } from "@/lib/dates";

export async function checkIn(id: string, i: { idType?: string; idNumber?: string; idVerified: boolean; note?: string; nationality?: string; allowDirty?: boolean }, actor: Actor) {
  await tx(async (t) => {
    const r = await lockReservation(t, id);
    if (r.status !== "confirmed") throw conflict("not_confirmed", r.status === "pending" ? "Confirm this reservation before checking the guest in." : `This reservation is ${r.status.replace("_", " ")}.`);
    if (r.check_in > today()) throw conflict("too_early", "The arrival date has not come yet. Change the dates first if the guest is here early.");
    if (r.check_out <= today()) throw conflict("stay_over", "The booked dates have passed. Change the dates first.");
    if (!i.idVerified) throw invalid("Check the guest's identity document first.", { idVerified: "Required before check-in." });
    const rooms = await t`select rm.number, rm.housekeeping from reservation_rooms rr join rooms rm on rm.id = rr.room_id where rr.reservation_id = ${id} and rr.active`;
    const notReady = rooms.filter((x) => !["clean", "inspected"].includes(x.housekeeping));
    if (notReady.length && !i.allowDirty) throw conflict("room_not_ready", `Room ${notReady.map((x) => x.number).join(", ")} is not ready yet. Move the guest or wait for housekeeping.`);
    const occupied = await t`select rm.number from reservation_rooms rr join rooms rm on rm.id = rr.room_id join reservation_rooms o on o.room_id = rr.room_id and o.active and o.reservation_id <> rr.reservation_id join reservations ro on ro.id = o.reservation_id and ro.status = 'checked_in' where rr.reservation_id = ${id} and rr.active`;
    if (occupied.length) throw conflict("occupied", `Room ${occupied.map((x) => x.number).join(", ")} still has a guest checked in.`);
    await t`update reservations set status = 'checked_in', updated_at = now() where id = ${id}`;
    await t`insert into check_ins (reservation_id, by_user, id_verified, note) values (${id}, ${actor.id}, true, ${i.note ?? ""})`;
    await t`update guests set id_type = coalesce(${i.idType || null}, id_type), id_number = coalesce(${i.idNumber || null}, id_number), nationality = coalesce(${i.nationality || null}, nationality) where id = ${r.guest_id}`;
    await audit(actor, "check_in", "reservation", id, { rooms: rooms.map((x) => x.number) }, t);
  });
}

export async function checkOut(id: string, i: { note?: string; allowBalance?: boolean }, actor: Actor) {
  const inv = await tx(async (t) => {
    const r = await lockReservation(t, id);
    if (r.status !== "checked_in") throw conflict("not_in_house", "This guest is not checked in.");
    const b = await balanceOf(id, t);
    if (D(b.balance).gt(0) && !i.allowBalance) throw conflict("balance_due", `ETB ${b.balance} is still due. Take payment before check-out.`);
    const open = await t`select number from restaurant_orders where reservation_id = ${id} and status not in ('paid','charged','cancelled')`;
    if (open.length) throw conflict("open_orders", `Restaurant order ${open.map((o) => "#" + o.number).join(", ")} is still open. Close it first.`);
    await t`insert into check_outs (reservation_id, by_user, balance_at_checkout, note) values (${id}, ${actor.id}, ${b.balance}, ${i.note ?? ""})`;
    const rooms = await t`select rr.id, rr.room_id, rr.check_in, rr.check_out, rm.number from reservation_rooms rr join rooms rm on rm.id = rr.room_id where rr.reservation_id = ${id} and rr.active`;
    for (const x of rooms) {
      // Leaving early hands the unused nights back to sale. The price stays as agreed; reception can adjust the folio.
      if (x.check_out > today()) {
        if (x.check_in < today()) await t`update reservation_rooms set check_out = ${today()} where id = ${x.id}`;
        else await t`delete from room_calendar where source = 'reservation' and source_id = ${x.id}`;
      }
      await t`update rooms set housekeeping = 'dirty', updated_at = now() where id = ${x.room_id}`;
      await t`insert into housekeeping_tasks (room_id, kind, priority, notes) values (${x.room_id}, 'checkout_clean', ${(await t`select 1 from reservation_rooms n join reservations nr on nr.id = n.reservation_id where n.room_id = ${x.room_id} and n.active and nr.status = 'confirmed' and n.check_in = ${today()}`).length ? "urgent" : "normal"}, '')`;
    }
    await t`update reservations set status = 'checked_out', updated_at = now() where id = ${id}`;
    const s = await loadSettings(t);
    if (s.features.loyalty) { const pts = D(b.due).div(100).times(s.billing.loyaltyPointsPer100).floor().toNumber(); if (pts > 0) await t`insert into loyalty_entries (guest_id, points, reason, reservation_id) values (${r.guest_id}, ${pts}, ${"Stay " + r.ref}, ${id})`; }
    await audit(actor, "check_out", "reservation", id, { balance: b.balance }, t);
    return issueInvoice(id, actor, t);
  });
  await notifyStaff("housekeeping.view", "housekeeping", "Rooms to clean after check-out", "", "/admin/housekeeping");
  await queueGuest("invoice_ready", id);
  return inv;
}

export async function folio(id: string, t: Tx = sql) {
  const [r] = await t`select r.id, r.ref, r.status, r.check_in, r.check_out, r.nights, r.subtotal, r.discount, r.service_charge, r.tax, r.total, r.rate_snapshot, r.created_at, g.full_name, g.email::text, g.phone, c.name as company, c.tin as company_tin
    from reservations r join guests g on g.id = r.guest_id left join corporate_accounts c on c.id = r.corporate_id where r.id = ${id}`;
  if (!r) throw notFound("Reservation");
  const rooms = await t`select rr.id, rr.room_id, rr.room_type_id, rr.check_in, rr.check_out, rr.amount, rm.number, rm.housekeeping, ty.name->>'en' as type from reservation_rooms rr join rooms rm on rm.id = rr.room_id join room_types ty on ty.id = rr.room_type_id where rr.reservation_id = ${id} order by rm.number`;
  const charges = await t`select id, kind, description, net, service_charge, tax, total, posted_at, voided_at, void_reason, order_id from folio_charges where reservation_id = ${id} order by posted_at`;
  const payments = await t`select id, tx_ref, method, status, currency, amount, fx_rate, amount_etb, refunded_etb, payer_reference, failure_reason, created_at, paid_at from payments where reservation_id = ${id} order by created_at`;
  return { reservation: r, rooms, charges, payments, balance: await balanceOf(id, t) };
}

export async function postCharge(id: string, i: { kind: string; description: string; amount: string }, actor: Actor) {
  const s = await loadSettings();
  return tx(async (t) => {
    const r = await lockReservation(t, id);
    if (!["confirmed", "checked_in"].includes(r.status)) throw conflict("closed", "Charges can only be added to an open stay.");
    const neg = D(i.amount).isNegative();
    if (D(i.amount).isZero() || (neg && i.kind !== "adjustment")) throw invalid("Enter an amount above zero. Use an adjustment to give money back.", { amount: "Not a valid amount." });
    const b = breakdown(D(i.amount).abs(), 0, s.billing), sg = neg ? "-" : "";
    const [c] = await t`insert into folio_charges (reservation_id, kind, description, net, service_charge, tax, total, posted_by) values (${id}, ${i.kind}, ${i.description}, ${sg + b.subtotal}, ${sg + b.service}, ${sg + b.tax}, ${sg + b.total}, ${actor.id}) returning id, total`;
    await audit(actor, "charge", "reservation", id, { ...i, total: c.total }, t);
    return c;
  });
}
export async function voidCharge(chargeId: string, reason: string, actor: Actor) {
  await tx(async (t) => {
    const [c] = await t`update folio_charges set voided_at = now(), void_reason = ${reason} where id = ${chargeId} and voided_at is null and order_id is null returning reservation_id, total`;
    if (!c) throw conflict("not_voidable", "Only an open, manually added charge can be voided.");
    await audit(actor, "void_charge", "reservation", c.reservation_id, { chargeId, total: c.total, reason }, t);
  });
}

/** Invoices are frozen snapshots: later price or tax changes never alter one that was issued. */
export async function issueInvoice(id: string, actor: Actor, t: Tx = sql) {
  const f = await folio(id, t), s = await loadSettings(t);
  const [{ n }] = await t`select nextval('invoice_seq') as n`;
  const number = `INV-${today().slice(0, 4)}-${String(n).padStart(5, "0")}`;
  const snapshot = { ...f, charges: f.charges.filter((c) => !c.voided_at), rooms: f.rooms, payments: f.payments.filter((p) => p.status === "succeeded"), hotel: s.hotel, billing: s.billing };
  const [inv] = await t`insert into invoices (number, reservation_id, snapshot, total, issued_by) values (${number}, ${id}, ${t.json(snapshot as unknown as Json)}, ${round2(f.balance.due)}, ${actor.id}) returning id, number`;
  await audit(actor, "invoice", "reservation", id, { number }, t);
  return { id: inv.id as string, number: inv.number as string };
}

export async function handleRequest(id: string, status: "approved" | "declined" | "done", response: string, actor: Actor) {
  const [q] = await sql`update guest_requests set status = ${status}, response = ${response}, handled_by = ${actor.id}, handled_at = now() where id = ${id} and status in ('open','approved') returning reservation_id, kind`;
  if (!q) throw conflict("handled", "This request has already been handled.");
  await audit(actor, `request_${status}`, "reservation", q.reservation_id, { kind: q.kind, response });
}
