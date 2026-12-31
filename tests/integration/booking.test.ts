import { describe, expect, it } from "vitest";
import { api, as, byRef, category, day, desk, sql, web } from "./helpers";
import { expireHolds, markNoShow } from "@/server/booking";

describe("double booking", () => {
  it("sells three rooms three times when thirty guests press the button together", async () => {
    const c = await category(3);
    const r = await Promise.all(Array.from({ length: 30 }, () => api("POST", "/bookings", web(c.id, 5, 8))));
    expect(r.filter((x) => x.status === 200)).toHaveLength(3);
    expect(r.filter((x) => x.status === 409).every((x) => x.data.error === "sold_out")).toBe(true);
    const [{ n, rooms }] = await sql`select count(*)::int as n, count(distinct room_id)::int as rooms from reservation_rooms where room_type_id = ${c.id} and active`;
    expect([n, rooms]).toEqual([3, 3]);
  });
  it("is refused by the database itself, even if the code were wrong", async () => {
    const c = await category(1); const a = await api("POST", "/bookings", web(c.id, 5, 8)); const r = await byRef(a.data.ref);
    await expect(sql`insert into reservation_rooms (reservation_id, room_type_id, room_id, check_in, check_out, nightly, amount) values (${r.id}, ${c.id}, ${c.rooms[0]}, ${day(7)}, ${day(9)}, '[]', 1)`).rejects.toMatchObject({ code: "23P01" });
  });
  it("lets one guest arrive the day another leaves", async () => {
    const c = await category(1); expect((await api("POST", "/bookings", web(c.id, 5, 8))).status).toBe(200); expect((await api("POST", "/bookings", web(c.id, 8, 9))).status).toBe(200); expect((await api("POST", "/bookings", web(c.id, 7, 8))).status).toBe(409);
  });
  it("does not put two staff moves in the same room", async () => {
    const c = await category(3), s = await as("receptionist");
    const [a, b] = await Promise.all([0, 1].map(() => api("POST", "/reservations", desk(c.id, 3, 5), { as: s })));
    const rr = await sql`select id, room_id from reservation_rooms where reservation_id in (${a.data.id}, ${b.data.id})`;
    const free = c.rooms.find((x) => !rr.some((y) => y.room_id === x))!;
    const m = await Promise.all(rr.map((x) => api("POST", `/reservation-rooms/${x.id}/assign`, { roomId: free }, { as: s })));
    expect(m.map((x) => x.status).sort()).toEqual([200, 409]);
  });
  it("keeps a room under repair out of sale, and refuses repairs over a guest", async () => {
    const c = await category(1), s = await as("housekeeping_manager");
    expect((await api("POST", "/maintenance", { roomId: c.rooms[0], title: "Leak", closeRoomDays: 4 }, { as: s })).status).toBe(200);
    expect((await api("POST", "/bookings", web(c.id, 1, 3))).status).toBe(409);
    expect((await api("POST", "/bookings", web(c.id, 5, 7))).status).toBe(200);
    expect((await api("POST", "/maintenance", { roomId: c.rooms[0], title: "Paint", scheduledFor: day(5), closeRoomDays: 2 }, { as: s })).status).toBe(409);
  });
});

describe("booking rules", () => {
  it("prices on the server and ignores a price sent by the browser", async () => {
    const c = await category(1, "1000.00"); const r = await api("POST", "/bookings", { ...web(c.id, 5, 7), total: "1.00", price: 1 });
    expect((await byRef(r.data.ref)).total).toBe("2530.00"); // 2 × 1000, +10% service, +15% VAT
  });
  it("mixes seasonal and standard nights", async () => {
    const c = await category(1, "1000.00"); await sql`insert into seasonal_rates (room_type_id, name, starts_on, ends_on, price) values (${c.id}, 'High', ${day(6)}, ${day(6)}, 1500)`;
    const q = (await api("GET", `/availability?checkIn=${day(5)}&checkOut=${day(8)}&adults=1`)).data.results.find((x: any) => x.roomType.id === c.id); expect(q.quote.subtotal).toBe("3500.00");
  });
  it("refuses bad input", async () => {
    const c = await category(2); const bad = async (o: object) => (await api("POST", "/bookings", { ...web(c.id, 5, 7), ...o })).status;
    expect(await bad({ checkIn: day(-1) })).toBe(422); expect(await bad({ checkOut: day(5) })).toBe(422); expect(await bad({ checkIn: "2027-02-30" })).toBe(422); expect(await bad({ adults: 9 })).toBe(422); expect(await bad({ adults: 0 })).toBe(422);
    expect(await bad({ acceptTerms: false })).toBe(422); expect(await bad({ guest: { fullName: "", email: "x", phone: "1" } })).toBe(422); expect(await bad({ paymentMethod: "bitcoin" })).toBe(422); expect(await bad({ checkOut: day(200) })).toBe(422); expect(await bad({ roomTypeId: "1 or 1=1" })).toBe(422);
  });
  it("hides categories the hotel has not published", async () => {
    const c = await category(1, "1000", { is_published: false }); expect((await api("POST", "/bookings", web(c.id, 5, 7))).status).toBe(404);
    expect((await api("GET", `/availability?checkIn=${day(5)}&checkOut=${day(7)}&adults=1`)).data.results.some((x: any) => x.roomType.id === c.id)).toBe(false);
  });
  it("uses a one-use coupon once under a race, and gives it back on cancellation", async () => {
    const c = await category(5), s = await as("receptionist"), code = "ONE" + Date.now(); await sql`insert into coupons (code, kind, value, max_uses) values (${code}, 'percent', 10, 1)`;
    const r = await Promise.all(Array.from({ length: 5 }, () => api("POST", "/bookings", web(c.id, 5, 7, { promo: code })))); const ok = r.filter((x) => x.status === 200);
    expect(ok).toHaveLength(1); const b = await byRef(ok[0].data.ref); expect(b.discount).toBe("200.00"); expect(b.total).toBe("2277.00");
    await api("POST", `/reservations/${b.id}/cancel`, { reason: "Changed plans" }, { as: s }); expect((await sql`select used from coupons where code = ${code}`)[0].used).toBe(0);
  });
  it("cancelling frees the room", async () => {
    const c = await category(1), s = await as("receptionist"), a = await byRef((await api("POST", "/bookings", web(c.id, 5, 7))).data.ref);
    expect((await api("POST", `/reservations/${a.id}/cancel`, { reason: "Guest asked" }, { as: s })).status).toBe(200); expect((await api("POST", `/reservations/${a.id}/cancel`, { reason: "Again" }, { as: s })).status).toBe(409);
    expect((await api("POST", "/bookings", web(c.id, 5, 7))).status).toBe(200);
  });
  it("lets unpaid holds lapse, but not one waiting on a transfer check", async () => {
    const c = await category(2); const a = await byRef((await api("POST", "/bookings", web(c.id, 5, 7))).data.ref), b = await byRef((await api("POST", "/bookings", web(c.id, 5, 7, { paymentMethod: "cash" }))).data.ref);
    await sql`update reservations set hold_expires_at = now() - interval '1 minute' where id in (${a.id}, ${b.id})`; await sql`insert into payments (tx_ref, reservation_id, method, amount, amount_etb, payer_reference) values (${"T" + Date.now()}, ${b.id}, 'bank_transfer', 10, 10, 'FT123')`;
    await expireHolds(); expect((await byRef(a.ref)).status).toBe("cancelled"); expect((await byRef(b.ref)).status).toBe("pending");
  });
  it("changes dates, reprices, and keeps the old booking when the new dates are full", async () => {
    const c = await category(1), s = await as("receptionist"); const a = await byRef((await api("POST", "/bookings", web(c.id, 5, 7))).data.ref); await api("POST", "/bookings", web(c.id, 10, 12));
    expect((await api("PATCH", `/reservations/${a.id}`, { checkIn: day(9), checkOut: day(11) }, { as: s })).status).toBe(409); expect((await byRef(a.ref)).check_in).toBe(day(5));
    expect((await api("PATCH", `/reservations/${a.id}`, { checkIn: day(6), checkOut: day(9) }, { as: s })).status).toBe(200); expect((await byRef(a.ref)).total).toBe("3795.00");
  });
  it("does not call a future guest a no-show", async () => { const c = await category(1), a = await byRef((await api("POST", "/bookings", web(c.id, 5, 7))).data.ref); await expect(markNoShow(a.id, { id: null, label: "t" } as any)).rejects.toThrow(); });
  it("splits several rooms so the parts equal the bill", async () => {
    const c = await category(3, "333.33"); const s = await as("receptionist"); const r = await api("POST", "/reservations", desk(c.id, 5, 6, { rooms: 3, adults: 3 }), { as: s });
    const [x] = await sql`select r.subtotal, (select sum(amount) from reservation_rooms where reservation_id = r.id) as parts from reservations r where id = ${r.data.id}`; expect(x.parts).toBe(x.subtotal);
  });
});

describe("a guest's private link", () => {
  it("opens only that booking", async () => {
    const c = await category(2); const a = (await api("POST", "/bookings", web(c.id, 5, 7))).data, b = (await api("POST", "/bookings", web(c.id, 5, 7))).data; const key = new URL("http://x" + a.link).searchParams.get("key")!;
    const ask = (ref: string, k?: string) => api("POST", `/bookings/${ref}/requests`, { key: k, kind: "other", details: "Hello" });
    expect((await ask(a.ref, key)).status).toBe(200); expect((await ask(b.ref, key)).status).toBe(404); expect((await ask(a.ref, "wrong")).status).toBe(404); expect((await ask(a.ref)).status).toBe(404);
  });
  it("never says whether a reference exists", async () => { const a = await api("POST", "/bookings/find", { ref: "AIH-NOPE22", email: "a@b.example" }); const c = await category(1), r = await api("POST", "/bookings", web(c.id, 5, 7)); const b = await api("POST", "/bookings/find", { ref: r.data.ref, email: "guest@test.example" }); expect(a.data).toEqual(b.data); });
});
