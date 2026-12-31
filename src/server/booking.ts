import { randomInt } from "node:crypto";
import { sql, tx, type Json, type Tx } from "./db";
import { AppError, conflict, invalid, notFound } from "./errors";
import { fxRate, loadSettings, type Settings } from "./settings";
import { audit, SYSTEM, type Actor } from "./audit";
import { sha256, token } from "./auth";
import { breakdown, D, round2, sum, type Breakdown } from "@/lib/money";
import { addDays, eachNight, isDate, nightsBetween, today } from "@/lib/dates";
import { notifyStaff, queueGuest } from "./notify";

export interface RoomType { id: string; slug: string; name: Record<string, string>; summary: Record<string, string>; max_adults: number; max_children: number; max_occupancy: number; beds: string; size_sqm: string | null; base_price: string; sale_price: string | null; is_published: boolean; is_sample: boolean }
export interface StayInput { checkIn: string; checkOut: string; adults: number; children: number }

const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRef = () => "AIH-" + Array.from({ length: 6 }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join("");

export function assertStay(s: StayInput, opts: { allowPast?: boolean } = {}) {
  if (!isDate(s.checkIn) || !isDate(s.checkOut)) throw invalid("Choose valid dates.", { checkIn: "Choose a valid date." });
  if (nightsBetween(s.checkIn, s.checkOut) < 1) throw invalid("Check-out must be after check-in.", { checkOut: "Must be after check-in." });
  if (nightsBetween(s.checkIn, s.checkOut) > 90) throw invalid("For stays over 90 nights please contact reception.", { checkOut: "Stays over 90 nights are arranged by reception." });
  if (!opts.allowPast && s.checkIn < today()) throw invalid("Check-in cannot be in the past.", { checkIn: "Cannot be in the past." });
  if (s.checkIn > addDays(today(), 730)) throw invalid("Bookings open up to two years ahead.", { checkIn: "Too far ahead." });
}

/** One price per night: seasonal rate first, then the sale price, then the standard price. */
export async function nightlyRates(type: Pick<RoomType, "id" | "base_price" | "sale_price">, from: string, to: string, t: Tx = sql) {
  const seasons = await t`select starts_on, ends_on, price, name from seasonal_rates where room_type_id = ${type.id} and starts_on < ${to} and ends_on >= ${from}`;
  return eachNight(from, to).map((date) => {
    const s = seasons.find((x) => x.starts_on <= date && x.ends_on >= date);
    return { date, price: round2(s?.price ?? type.sale_price ?? type.base_price), rate: (s?.name as string) ?? (type.sale_price ? "Offer" : "Standard") };
  });
}

export async function findCoupon(code: string | undefined, stay: StayInput, roomTypeId: string | null, t: Tx = sql) {
  if (!code?.trim()) return null;
  const [c] = await t`select * from coupons where code = ${code.trim()} and is_active`;
  const no = (m: string) => new AppError(422, "coupon", m, { promo: m });
  if (!c) throw no("This code is not valid.");
  if ((c.starts_on && today() < c.starts_on) || (c.ends_on && today() > c.ends_on)) throw no("This code is not active today.");
  if (c.max_uses !== null && c.used >= c.max_uses) throw no("This code has been fully used.");
  if (nightsBetween(stay.checkIn, stay.checkOut) < c.min_nights) throw no(`This code needs a stay of at least ${c.min_nights} nights.`);
  if (c.room_type_id && roomTypeId && c.room_type_id !== roomTypeId) throw no("This code is for a different room category.");
  return c;
}
export const couponDiscount = (c: { kind: string; value: string } | null, subtotal: string) =>
  !c ? "0.00" : round2(c.kind === "percent" ? D(subtotal).times(c.value).div(100) : D(c.value).gt(subtotal) ? subtotal : c.value);

export interface Quote extends Breakdown { nights: number; rooms: number; nightly: { date: string; price: string; rate: string }[]; perNight: string }
export async function quoteType(type: RoomType, stay: StayInput, rooms: number, coupon: any, settings: Settings, extraPercent = 0, t: Tx = sql): Promise<Quote> {
  const nightly = await nightlyRates(type, stay.checkIn, stay.checkOut, t);
  const gross = round2(sum(nightly.map((n) => n.price)).times(rooms));
  const byCoupon = couponDiscount(coupon && (!coupon.room_type_id || coupon.room_type_id === type.id) ? coupon : null, gross);
  const discount = round2(D(byCoupon).plus(D(gross).minus(byCoupon).times(extraPercent).div(100)));
  return { ...breakdown(gross, discount, settings.billing), nights: nightly.length, rooms, nightly, perNight: round2(sum(nightly.map((n) => n.price)).div(nightly.length)) };
}

const freeRooms = (t: Tx, typeId: string, from: string, to: string, except: string | null = null) => t<{ id: string; number: string }[]>`
  select r.id, r.number from rooms r where r.room_type_id = ${typeId} and r.is_active and r.housekeeping <> 'out_of_service'
    and not exists (select 1 from room_calendar c where c.room_id = r.id and c.during && daterange(${from}, ${to})
      and not (c.source = 'reservation' and c.source_id in (select id from reservation_rooms where reservation_id = ${except})))
  order by r.floor, r.number`;

export function fits(type: Pick<RoomType, "max_adults" | "max_occupancy">, rooms: number, s: StayInput) {
  return s.adults >= rooms && type.max_adults * rooms >= s.adults && type.max_occupancy * rooms >= s.adults + s.children;
}

export async function searchAvailability(stay: StayInput & { rooms: number; promo?: string }, opts: { unpublished?: boolean } = {}) {
  assertStay(stay, { allowPast: false });
  const settings = await loadSettings();
  let coupon: any = null, promoError: string | null = null;
  try { coupon = await findCoupon(stay.promo, stay, null); } catch (e) { promoError = (e as Error).message; }
  const types = await sql<RoomType[]>`select * from room_types where ${opts.unpublished ? sql`true` : sql`is_published`} order by sort, base_price`;
  const results = await Promise.all(types.map(async (type) => {
    const left = (await freeRooms(sql, type.id, stay.checkIn, stay.checkOut)).length;
    return { type, left, fits: fits(type, stay.rooms, stay), available: left >= stay.rooms && fits(type, stay.rooms, stay), quote: await quoteType(type, stay, stay.rooms, coupon, settings) };
  }));
  return { results, promoError, promoApplied: !!coupon };
}

export interface NewReservation extends StayInput {
  roomTypeId: string; rooms: number; roomIds?: string[]; promo?: string; source: "web" | "walk_in" | "phone" | "email" | "corporate" | "agent";
  guest: { fullName: string; email?: string | null; phone?: string | null; nationality?: string | null }; guestId?: string | null;
  paymentMethod: string; displayCurrency?: string; specialRequests?: string; eta?: string; locale?: string; corporateId?: string | null; groupName?: string; confirm?: boolean;
}
export const MANUAL_METHODS = ["cash", "bank_transfer", "cbe_birr", "card_terminal"];

export async function createReservation(input: NewReservation, actor: Actor) {
  const staff = input.source !== "web";
  assertStay(input);
  const settings = await loadSettings();
  const key = token(24);
  const r = await tx(async (t) => {
    const [type] = await t<RoomType[]>`select * from room_types where id = ${input.roomTypeId}`;
    if (!type || (!staff && !type.is_published)) throw notFound("Room category");
    if (!fits(type, input.rooms, input)) throw invalid("That many guests will not fit in the rooms you chose.", { adults: "Too many guests for this category." });
    // Bookings for one category queue up here; the exclusion constraint on room_calendar is the final guard.
    await t`select pg_advisory_xact_lock(hashtextextended(${"type:" + type.id}, 0))`;
    const free = await freeRooms(t, type.id, input.checkIn, input.checkOut);
    const chosen = input.roomIds?.length ? free.filter((f) => input.roomIds!.includes(f.id)) : free.slice(0, input.rooms);
    if (chosen.length < input.rooms) throw conflict("sold_out", "Those rooms were just taken. Please choose another category or other dates.");
    const coupon = await findCoupon(input.promo, input, type.id, t);
    if (coupon) {
      const used = await t`update coupons set used = used + 1 where id = ${coupon.id} and (max_uses is null or used < max_uses) returning id`;
      if (!used.length) throw conflict("coupon_used", "This code has been fully used.");
    }
    let corp = 0;
    if (input.corporateId) { const [c] = await t`select discount_percent from corporate_accounts where id = ${input.corporateId} and is_active`; if (!c) throw notFound("Corporate account"); corp = Number(c.discount_percent); }
    const q = await quoteType(type, input, input.rooms, coupon, settings, corp, t);

    let guestId = input.guestId ?? null;
    if (!guestId && staff && input.guest.phone) guestId = (await t`select id from guests where phone = ${input.guest.phone} and lower(full_name) = lower(${input.guest.fullName}) limit 1`)[0]?.id ?? null;
    if (!guestId) [{ id: guestId }] = await t`insert into guests (full_name, email, phone, nationality) values (${input.guest.fullName}, ${input.guest.email || null}, ${input.guest.phone || null}, ${input.guest.nationality || null}) returning id` as any;

    const manual = MANUAL_METHODS.includes(input.paymentMethod);
    const confirmed = staff && input.confirm !== false;
    const holdMinutes = manual ? settings.billing.manualHoldHours * 60 : settings.billing.holdMinutes;
    const [res] = await t`insert into reservations (ref, access_hash, guest_id, source, status, check_in, check_out, adults, children, subtotal, discount, service_charge, tax, total,
        rate_snapshot, coupon_id, corporate_id, group_name, payment_method, display_currency, hold_expires_at, eta, special_requests, locale, approved_by, created_by)
      values (${newRef()}, ${sha256(key)}, ${guestId}, ${input.source}, ${confirmed ? "confirmed" : "pending"}, ${input.checkIn}, ${input.checkOut}, ${input.adults}, ${input.children},
        ${q.subtotal}, ${q.discount}, ${q.service}, ${q.tax}, ${q.total}, ${t.json({ nightly: q.nightly, billing: settings.billing, coupon: coupon?.code ?? null, usd: await fxRate("USD", t) } as unknown as Json)},
        ${coupon?.id ?? null}, ${input.corporateId ?? null}, ${input.groupName || null}, ${input.paymentMethod}, ${input.displayCurrency ?? "ETB"},
        ${confirmed ? null : t`now() + ${holdMinutes} * interval '1 minute'`}, ${input.eta || null}, ${input.specialRequests ?? ""}, ${input.locale ?? "en"}, ${confirmed ? actor.id : null}, ${staff ? actor.id : null})
      returning id, ref, total, hold_expires_at, status`;
    // The amount is split across rooms with the remainder on the last one, so the parts always add up.
    const each = round2(D(q.subtotal).div(input.rooms));
    for (let i = 0; i < chosen.length; i++) {
      const amount = i === chosen.length - 1 ? round2(D(q.subtotal).minus(D(each).times(chosen.length - 1))) : each;
      await t`insert into reservation_rooms (reservation_id, room_type_id, room_id, check_in, check_out, nightly, amount) values (${res.id}, ${type.id}, ${chosen[i].id}, ${input.checkIn}, ${input.checkOut}, ${t.json(q.nightly as unknown as Json)}, ${amount})`;
    }
    await audit(actor, "create", "reservation", res.id, { ref: res.ref, source: input.source, total: q.total, rooms: chosen.map((c) => c.number) }, t);
    return { id: res.id as string, ref: res.ref as string, total: res.total as string, status: res.status as string, holdExpiresAt: res.hold_expires_at as Date | null, key };
  });
  await notifyStaff("reservations.view", "reservation", `New reservation ${r.ref}`, `${input.guest.fullName}, ${input.checkIn} to ${input.checkOut}`, `/admin/reservations/${r.id}`);
  await queueGuest(r.status === "confirmed" ? "booking_confirmed" : "booking_received", r.id, { key: r.key });
  return r;
}

export const publicLink = (ref: string, key: string) => `${process.env.APP_URL ?? "http://localhost:3000"}/booking/${ref}?key=${key}`;

export async function lockReservation(t: Tx, id: string) {
  const [r] = await t`select * from reservations where id = ${id} for update`;
  if (!r) throw notFound("Reservation");
  return r;
}
/** Cancelled and expired bookings give back the room, the coupon use and any payment still waiting. */
async function release(t: Tx, r: any, status: "cancelled" | "no_show", reason: string) {
  await t`update reservations set status = ${status}, cancelled_at = now(), cancel_reason = ${reason}, hold_expires_at = null, updated_at = now() where id = ${r.id}`;
  await t`update reservation_rooms set active = false where reservation_id = ${r.id}`;
  if (r.coupon_id && status === "cancelled") await t`update coupons set used = greatest(0, used - 1) where id = ${r.coupon_id}`;
  if (status === "cancelled") await t`update payments set status = 'cancelled', failure_reason = 'Booking cancelled' where reservation_id = ${r.id} and status = 'pending'`;
}
export async function cancelReservation(id: string, reason: string, actor: Actor) {
  await tx(async (t) => {
    const r = await lockReservation(t, id);
    if (!["pending", "confirmed"].includes(r.status)) throw conflict("not_cancellable", `A ${r.status.replace("_", " ")} reservation cannot be cancelled.`);
    await release(t, r, "cancelled", reason);
    await audit(actor, "cancel", "reservation", id, { reason }, t);
  });
  const [r] = await sql`select ref from reservations where id = ${id}`;
  await notifyStaff("reservations.view", "cancellation", `Reservation ${r.ref} cancelled`, reason, `/admin/reservations/${id}`);
  await queueGuest("booking_cancelled", id);
}
export async function markNoShow(id: string, actor: Actor) {
  await tx(async (t) => {
    const r = await lockReservation(t, id);
    if (r.status !== "confirmed" || r.check_in > today()) throw conflict("not_no_show", "Only a confirmed guest whose arrival date has come can be marked as a no-show.");
    await release(t, r, "no_show", "Guest did not arrive");
    await audit(actor, "no_show", "reservation", id, {}, t);
  });
}
export async function confirmReservation(id: string, actor: Actor, t0?: Tx) {
  const run = async (t: Tx) => {
    const r = await lockReservation(t, id);
    if (r.status !== "pending") return false;
    await t`update reservations set status = 'confirmed', hold_expires_at = null, approved_by = ${actor.id}, updated_at = now() where id = ${id}`;
    await audit(actor, "confirm", "reservation", id, {}, t);
    return true;
  };
  const changed = t0 ? await run(t0) : await tx(run);
  if (changed && !t0) await queueGuest("booking_confirmed", id);
  return changed;
}

export async function modifyReservation(id: string, change: Partial<StayInput> & { roomTypeId?: string; specialRequests?: string; internalNotes?: string; eta?: string }, actor: Actor) {
  const settings = await loadSettings();
  const moved = await tx(async (t) => {
    const r = await lockReservation(t, id);
    if (!["pending", "confirmed", "checked_in"].includes(r.status)) throw conflict("closed", "This reservation is closed and can no longer be changed.");
    const stay = { checkIn: change.checkIn ?? r.check_in, checkOut: change.checkOut ?? r.check_out, adults: change.adults ?? r.adults, children: change.children ?? r.children };
    const rooms = await t`select rr.*, rm.number from reservation_rooms rr join rooms rm on rm.id = rr.room_id where reservation_id = ${id} and active order by rm.number`;
    const typeId = change.roomTypeId ?? rooms[0].room_type_id;
    const repriced = stay.checkIn !== r.check_in || stay.checkOut !== r.check_out || typeId !== rooms[0].room_type_id;
    if (r.status === "checked_in" && stay.checkIn !== r.check_in) throw conflict("arrived", "The guest has already arrived, so the check-in date is fixed.");
    if (repriced) assertStay(stay, { allowPast: r.status === "checked_in" });
    const [type] = await t<RoomType[]>`select * from room_types where id = ${typeId}`;
    if (!type) throw notFound("Room category");
    if (!fits(type, rooms.length, stay)) throw invalid("That many guests will not fit.", { adults: "Too many guests." });
    if (repriced) {
      await t`select pg_advisory_xact_lock(hashtextextended(${"type:" + typeId}, 0))`;
      const free = await freeRooms(t, typeId, stay.checkIn, stay.checkOut, id);
      const keep = rooms.filter((x) => free.some((f) => f.id === x.room_id)).map((x) => x.room_id as string);
      const pick = [...keep, ...free.map((f) => f.id).filter((f) => !keep.includes(f))].slice(0, rooms.length);
      if (pick.length < rooms.length) throw conflict("sold_out", "There are not enough free rooms for those dates.");
      const coupon = r.coupon_id ? (await t`select * from coupons where id = ${r.coupon_id}`)[0] : null;
      const corp = r.corporate_id ? Number((await t`select discount_percent d from corporate_accounts where id = ${r.corporate_id}`)[0].d) : 0;
      const q = await quoteType(type, stay, rooms.length, coupon, settings, corp, t);
      const each = round2(D(q.subtotal).div(rooms.length));
      await t`update reservation_rooms set active = false where reservation_id = ${id}`;
      for (let i = 0; i < rooms.length; i++) await t`update reservation_rooms set room_type_id = ${typeId}, room_id = ${pick[i]}, check_in = ${stay.checkIn}, check_out = ${stay.checkOut},
        nightly = ${t.json(q.nightly as unknown as Json)}, amount = ${i === rooms.length - 1 ? round2(D(q.subtotal).minus(D(each).times(rooms.length - 1))) : each}, active = true where id = ${rooms[i].id}`;
      await t`update reservations set subtotal = ${q.subtotal}, discount = ${q.discount}, service_charge = ${q.service}, tax = ${q.tax}, total = ${q.total},
        rate_snapshot = rate_snapshot || ${t.json({ nightly: q.nightly } as unknown as Json)} where id = ${id}`;
    }
    await t`update reservations set check_in = ${stay.checkIn}, check_out = ${stay.checkOut}, adults = ${stay.adults}, children = ${stay.children},
      special_requests = ${change.specialRequests ?? r.special_requests}, internal_notes = ${change.internalNotes ?? r.internal_notes}, eta = ${change.eta ?? r.eta}, updated_at = now() where id = ${id}`;
    await audit(actor, "modify", "reservation", id, { before: { checkIn: r.check_in, checkOut: r.check_out, adults: r.adults, children: r.children, total: r.total }, change }, t);
    return repriced;
  });
  if (moved) await queueGuest("booking_changed", id, { dedupe: String(Date.now()) });
}

/** Move one room of a booking to another physical room without touching the price. */
export async function assignRoom(reservationRoomId: string, roomId: string, actor: Actor) {
  await tx(async (t) => {
    const [rr] = await t`select rr.*, r.status from reservation_rooms rr join reservations r on r.id = rr.reservation_id where rr.id = ${reservationRoomId} for update of rr`;
    if (!rr || !rr.active) throw notFound("Room allocation");
    if (rr.status === "checked_out") throw conflict("closed", "The guest has already left.");
    const [room] = await t`select * from rooms where id = ${roomId} for update`;
    if (!room?.is_active || room.housekeeping === "out_of_service") throw conflict("room_closed", "That room is not in service.");
    const [old] = await t`select number, id from rooms where id = ${rr.room_id}`;
    await t`update reservation_rooms set room_id = ${roomId} where id = ${reservationRoomId}`;
    if (rr.status === "checked_in" && old.id !== roomId) {
      await t`update rooms set housekeeping = 'dirty', updated_at = now() where id = ${old.id}`;
      await t`insert into housekeeping_tasks (room_id, kind, priority, notes) values (${old.id}, 'checkout_clean', 'high', 'Guest moved to another room')`;
    }
    await audit(actor, "assign_room", "reservation", rr.reservation_id, { from: old.number, to: room.number }, t);
  });
}

export async function freeRoomsFor(typeId: string | null, from: string, to: string, except: string | null) {
  return sql`select r.id, r.number, r.floor, r.housekeeping, r.room_type_id, t.name->>'en' as type from rooms r join room_types t on t.id = r.room_type_id
    where r.is_active and r.housekeeping <> 'out_of_service' and (${typeId}::uuid is null or r.room_type_id = ${typeId})
    and not exists (select 1 from room_calendar c where c.room_id = r.id and c.during && daterange(${from}, ${to})
      and not (c.source = 'reservation' and c.source_id in (select id from reservation_rooms where reservation_id = ${except})))
    order by r.floor, r.number`;
}

export async function expireHolds() {
  // A guest who already told us they sent a transfer is waiting on us, so that hold never lapses by itself.
  const due = await sql`select id, ref from reservations r where status = 'pending' and hold_expires_at < now()
    and not exists (select 1 from payments p where p.reservation_id = r.id and p.status = 'pending' and p.payer_reference is not null)`;
  let n = 0;
  for (const { id } of due) {
    await tx(async (t) => {
      const r = await lockReservation(t, id);
      if (r.status !== "pending" || !r.hold_expires_at || r.hold_expires_at > new Date()) return;
      await release(t, r, "cancelled", "Payment was not completed in time");
      await audit(SYSTEM, "expire", "reservation", id, {}, t);
      n++;
    });
  }
  return n;
}

export async function findByLink(ref: string, key: string) {
  const [r] = await sql`select id from reservations where ref = ${ref.toUpperCase()} and access_hash = ${sha256(key)}`;
  return (r?.id as string) ?? null;
}
