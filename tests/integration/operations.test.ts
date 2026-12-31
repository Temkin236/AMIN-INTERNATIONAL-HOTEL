import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { api, as, byRef, category, day, desk, sql } from "./helpers";
import { cashDay } from "@/server/operations";
import { kpis } from "@/server/analytics";
import { runJobs, JOBS } from "@/server/jobs";
const ok = (r: { status: number; data: any }) => { expect(r.status, JSON.stringify(r.data)).toBe(200); return r.data; };
async function guestIn(price = "1000.00") {
  const c = await category(1, price), s = await as("receptionist"), r = ok(await api("POST", "/reservations", desk(c.id, 0, 2), { as: s }));
  ok(await api("POST", `/reservations/${r.id}/check-in`, { idVerified: true, idType: "passport", idNumber: "EP1" }, { as: s })); return { id: r.id as string, ref: r.ref as string, room: c.rooms[0], s };
}
async function dish(price = "100.00") {
  const [cat] = await sql`insert into menu_categories (name) values (${sql.json({ en: "Test" })}) returning id`;
  const [m] = await sql`insert into menu_items (category_id, name, price, station) values (${cat.id}, ${sql.json({ en: "Dish " + randomUUID().slice(0, 5) })}, ${price}, 'kitchen') returning id`;
  const [i] = await sql`insert into inventory_items (sku, name, category, unit, on_hand, reorder_level) values (${randomUUID().slice(0, 8)}, 'Flour', 'food', 'kg', 0, 2) returning id`; return { menu: m.id as string, stock: i.id as string };
}
describe("a stay from arrival to departure", () => {
  it("blocks check-in until the room is clean and the identity document is seen", async () => {
    const c = await category(1), s = await as("receptionist"), r = ok(await api("POST", "/reservations", desk(c.id, 0, 1), { as: s })); const go = (b: object) => api("POST", `/reservations/${r.id}/check-in`, b, { as: s });
    expect((await go({ idVerified: false })).status).toBe(422); await sql`update rooms set housekeeping = 'dirty' where id = ${c.rooms[0]}`; expect((await go({ idVerified: true })).data.error).toBe("room_not_ready"); await sql`update rooms set housekeeping = 'inspected' where id = ${c.rooms[0]}`; ok(await go({ idVerified: true })); expect((await go({ idVerified: true })).status).toBe(409);
  });
  it("will not let a guest leave owing money, then issues one numbered invoice and calls housekeeping", async () => {
    const g = await guestIn(); const out = () => api("POST", `/reservations/${g.id}/check-out`, {}, { as: g.s }); expect((await out()).data.error).toBe("balance_due"); expect((await api("POST", `/reservations/${g.id}/check-out`, { allowBalance: true }, { as: g.s })).status).toBe(403);
    ok(await api("POST", `/reservations/${g.id}/charges`, { kind: "laundry", description: "Laundry", amount: "100" }, { as: g.s })); expect((await byRef(g.ref)).balance).toBe("2656.50"); ok(await api("POST", `/reservations/${g.id}/payments`, { method: "cash", amount: "2656.50" }, { as: g.s })); ok(await out()); expect((await out()).status).toBe(409);
    const inv = await sql`select total, number from invoices where reservation_id = ${g.id}`; expect(inv).toHaveLength(1); expect(inv[0].total).toBe("2656.50"); expect((await sql`select housekeeping from rooms where id = ${g.room}`)[0].housekeeping).toBe("dirty"); expect((await sql`select 1 from housekeeping_tasks where room_id = ${g.room} and kind = 'checkout_clean'`).length).toBe(1);
  });
  it("puts the room back on sale when the guest leaves early", async () => { const g = await guestIn(); await api("POST", `/reservations/${g.id}/payments`, { method: "cash", amount: "2530" }, { as: g.s }); ok(await api("POST", `/reservations/${g.id}/check-out`, {}, { as: g.s })); expect((await sql`select 1 from room_calendar where room_id = ${g.room} and during && daterange(${day(0)}, ${day(3)})`).length).toBe(0); });
  it("lets cleaners change only their own tasks", async () => {
    const c = await category(1), m = await as("housekeeping_manager"), w = await as("housekeeping_staff"); const t = ok(await api("POST", "/housekeeping/tasks", { roomId: c.rooms[0], kind: "deep_clean" }, { as: m })); const step = (s: string, by: string) => api("PATCH", `/housekeeping/tasks/${t.id}`, { status: s }, { as: by });
    expect((await step("in_progress", w)).status).toBe(409); const [e] = await sql`select id from employees where full_name = 'housekeeping_staff'`; ok(await api("POST", `/housekeeping/tasks/${t.id}/assign`, { employeeId: e.id }, { as: m })); ok(await step("in_progress", w)); expect((await step("inspected", w)).status).toBe(403); ok(await step("done", w)); ok(await step("inspected", m)); expect((await sql`select housekeeping from rooms where id = ${c.rooms[0]}`)[0].housekeeping).toBe("inspected");
  });
});
describe("restaurant and stock", () => {
  it("charges a meal to the room once, and uses up the recipe", async () => {
    const g = await guestIn(), d = await dish(), w = await as("restaurant_staff"), m = await as("restaurant_manager"); ok(await api("POST", "/inventory/move", { itemId: d.stock, kind: "receive", qty: "5" }, { as: m })); ok(await api("POST", `/menu-items/${d.menu}/recipe`, { lines: [{ itemId: d.stock, qty: 0.25 }] }, { as: m }));
    const o = ok(await api("POST", "/orders", { type: "room_service", reservationId: g.id, lines: [{ menuItemId: d.menu, qty: 4 }] }, { as: w })); expect(o.total).toBe("506.00"); expect((await api("POST", `/reservations/${g.id}/check-out`, {}, { as: g.s })).status).toBe(409);
    const two = await Promise.all([1, 2].map(() => api("POST", `/orders/${o.id}/charge`, { reservationId: g.id }, { as: w }))); expect(two.map((x) => x.status).sort()).toEqual([200, 409]); expect((await byRef(g.ref)).due).toBe("3036.00"); expect((await sql`select on_hand from inventory_items where id = ${d.stock}`)[0].on_hand).toBe("4.000");
  });
  it("ignores a price sent by the till", async () => { const d = await dish("80"), w = await as("restaurant_staff"); const o = ok(await api("POST", "/orders", { type: "takeaway", lines: [{ menuItemId: d.menu, qty: 1, price: 1 }] }, { as: w })); expect(o.total).toBe("101.20"); ok(await api("POST", `/orders/${o.id}/pay`, { method: "cash" }, { as: w })); expect((await api("POST", `/orders/${o.id}/pay`, { method: "cash" }, { as: w })).status).toBe(409); });
  it("will not charge a guest who is not in the hotel", async () => { const d = await dish(), w = await as("restaurant_staff"), c = await category(1), r = ok(await api("POST", "/reservations", desk(c.id, 4, 5), { as: await as("receptionist") })); const o = ok(await api("POST", "/orders", { type: "takeaway", lines: [{ menuItemId: d.menu, qty: 1 }] }, { as: w })); expect((await api("POST", `/orders/${o.id}/charge`, { reservationId: r.id }, { as: w })).data.error).toBe("not_in_house"); });
  it("never goes below zero, warns when low, and receives a delivery once", async () => {
    const d = await dish(), m = await as("inventory_manager"); expect((await api("POST", "/inventory/move", { itemId: d.stock, kind: "use", qty: "1" }, { as: m })).data.error).toBe("no_stock"); const [s] = await sql`insert into suppliers (name) values ('S') returning id`;
    const po = ok(await api("POST", "/purchase-orders", { supplierId: s.id, lines: [{ itemId: d.stock, qty: "3", unitCost: "12.50" }] }, { as: m })); const got = await Promise.all([1, 2].map(() => api("POST", `/purchase-orders/${po.id}/receive`, {}, { as: m }))); expect(got.map((x) => x.status).sort()).toEqual([200, 409]); expect((await sql`select on_hand, unit_cost from inventory_items where id = ${d.stock}`)[0]).toMatchObject({ on_hand: "3.000", unit_cost: "12.50" });
    const race = await Promise.all(Array.from({ length: 5 }, () => api("POST", "/inventory/move", { itemId: d.stock, kind: "use", qty: "1" }, { as: m }))); expect(race.filter((x) => x.status === 200)).toHaveLength(3); expect((await sql`select 1 from notifications where kind = 'low_stock'`).length).toBeGreaterThan(0);
  });
});
describe("books", () => {
  it("adds up the drawer and demands a reason for a difference", async () => { const f = await as("accountant"); const before = await cashDay(day(0)); ok(await api("POST", "/manage/expenses", { category: "supplies", description: "Soap", amount: "40", paid_from: "cash", spent_on: day(0) }, { as: f })); const c = await cashDay(day(0)); expect(+before.expected - +c.expected).toBeCloseTo(40, 5); expect((await api("POST", "/finance/cash-day", { date: day(0), counted: "0", note: "" }, { as: f })).status).toBe(422); ok(await api("POST", "/finance/cash-day", { date: day(0), counted: "0", note: "Test count" }, { as: f })); expect((await api("POST", "/finance/cash-day", { date: day(0), counted: "0", note: "Again" }, { as: f })).status).toBe(409); });
  it("works out occupancy, ADR and RevPAR consistently", async () => { const k = await kpis(day(0), day(3)); expect(k.sold).toBeGreaterThan(0); expect(+k.adr * k.sold).toBeCloseTo(+k.revenue, 0); expect(k.occupancy).toBeLessThanOrEqual(100); });
});
describe("settings, messages and jobs", () => {
  it("checks settings and records the change", async () => { const o = await as("owner"); expect((await api("PATCH", "/settings/billing", { vatPercent: 150 }, { as: o })).status).toBe(422); ok(await api("PATCH", "/settings/billing", { vatPercent: 15 }, { as: o })); expect((await sql`select 1 from audit_logs where entity = 'settings'`).length).toBeGreaterThan(0); });
  it("publishes nothing by itself without a connected account", async () => { const o = await as("owner"); ok(await api("POST", "/marketing/posts", { title: "Hello", platforms: ["instagram", "tiktok"], status: "scheduled", scheduledAt: new Date(Date.now() - 60000).toISOString() }, { as: o })); ok(await api("POST", "/marketing/publish-due", {}, { as: o })); expect((await sql`select status from marketing_posts where title = 'Hello'`)[0].status).toBe("needs_manual"); });
  it("runs every scheduled job without error", async () => { const r: any = await runJobs(); expect(Object.keys(JOBS).length).toBeGreaterThan(5); expect(Object.values(r).filter((x: any) => x?.error), JSON.stringify(r)).toHaveLength(0); });
  it("makes a new login choose its own password before anything else", async () => { const root = await as("super_admin"), r = ok(await api("POST", "/users", { email: `n${Date.now()}@test.example`, fullName: "New Person", role: "owner" }, { as: root })); const l = await api("POST", "/auth/login", { email: (await sql`select email::text from users where id = ${r.id}`)[0].email, password: r.temporaryPassword }); const s = /aih_session=([^;]+)/.exec(l.headers.get("set-cookie")!)![1]; expect((await api("GET", "/reservations", undefined, { as: s })).data.error).toBe("change_password"); });
});
