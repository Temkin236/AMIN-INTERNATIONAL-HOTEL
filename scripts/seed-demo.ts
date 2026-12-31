import "./env";
import { sql, type Json } from "../src/server/db";
import { seed } from "../src/server/seed";
import { hashPassword, sha256, token } from "../src/server/auth";
import { saveSetting } from "../src/server/settings";
import { breakdown, D, round2 } from "../src/lib/money";
import { addDays, eachNight, today } from "../src/lib/dates";
import { ROLES } from "../src/lib/permissions";

/** Fills an EMPTY database with invented records so the system can be explored. Everything sold online is marked Sample. */
if ((await sql`select 1 from reservations limit 1`).length || (await sql`select 1 from room_types where not is_sample limit 1`).length) { console.error("This database already has real records. Demo data was not added."); process.exit(1); }
if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEMO) { console.error("Refusing to add demo data in production. Set ALLOW_DEMO=1 if this really is a demo site."); process.exit(1); }
await seed();
let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const j = (v: unknown) => sql.json(v as Json), T = today();
await saveSetting("demo", { enabled: true }, null);

const pw = process.env.DEMO_PASSWORD ?? token(9), hash = await hashPassword(pw), users: Record<string, string> = {};
for (const r of ROLES) users[r.key] = (await sql`insert into users (email, full_name, password_hash, kind, role_key) values (${r.key.replace(/_/g, ".") + "@demo.example"}, ${"Demo " + r.name}, ${hash}, 'staff', ${r.key}) on conflict (email) do update set password_hash = excluded.password_hash returning id`)[0].id;
const by = users.receptionist;
const dep = Object.fromEntries((await sql`select key, id from departments`).map((d) => [d.key, d.id]));
const staff: [string, string, string, string | null][] = [["Selam T.", "front_office", "Receptionist", "receptionist"], ["Dawit A.", "front_office", "Night receptionist", null], ["Hirut M.", "housekeeping", "Housekeeping manager", "housekeeping_manager"], ["Almaz B.", "housekeeping", "Room attendant", "housekeeping_staff"], ["Tigist W.", "housekeeping", "Room attendant", null], ["Bekele G.", "restaurant", "Restaurant manager", "restaurant_manager"], ["Marta K.", "restaurant", "Waiter", "restaurant_staff"], ["Yonas D.", "restaurant", "Cook", null], ["Kebede L.", "maintenance", "Technician", null], ["Rahel S.", "finance", "Accountant", "accountant"]];
const emp: string[] = [];
for (const [i, [n, d, p, u]] of staff.entries()) emp.push((await sql`insert into employees (employee_no, full_name, department_id, position, user_id, hired_on) values (${"E" + String(i + 1).padStart(3, "0")}, ${n}, ${dep[d]}, ${p}, ${u ? users[u] : null}, ${addDays(T, -200 - i * 30)}) returning id`)[0].id);
for (const [i, e] of emp.entries()) for (let d = -2; d < 7; d++) if ((i + d) % 7) await sql`insert into shifts (employee_id, starts_at, ends_at) values (${e}, ${addDays(T, d) + (i % 3 === 1 ? "T14:00:00+03:00" : "T06:00:00+03:00")}, ${addDays(T, d) + (i % 3 === 1 ? "T22:00:00+03:00" : "T14:00:00+03:00")})`;

const types = [
  { slug: "sample-standard", en: "Standard room (sample)", sum: "A sample category, shown so the booking system can be tried.", a: 2, c: 1, o: 3, beds: "1 double bed", size: 20, price: "3200", sale: null, n: 8, am: ["wifi", "hot_water", "desk", "towels"] },
  { slug: "sample-twin", en: "Twin room (sample)", sum: "A sample category with two beds.", a: 2, c: 1, o: 3, beds: "2 single beds", size: 22, price: "3600", sale: "3300", n: 6, am: ["wifi", "hot_water", "tv", "towels"] },
  { slug: "sample-family", en: "Family room (sample)", sum: "A sample category for families.", a: 3, c: 2, o: 5, beds: "1 double and 2 single beds", size: 32, price: "5400", sale: null, n: 4, am: ["wifi", "hot_water", "tv", "fridge", "towels"] },
  { slug: "sample-suite", en: "Suite (sample)", sum: "A sample category with a sitting area.", a: 2, c: 2, o: 4, beds: "1 king bed", size: 45, price: "8200", sale: null, n: 2, am: ["wifi", "hot_water", "tv", "fridge", "balcony", "coffee", "safe", "towels"] },
];
const rooms: { id: string; type: number; number: string }[] = [], ids: string[] = [];
for (const [i, t] of types.entries()) {
  const [r] = await sql`insert into room_types (slug, name, summary, description, max_adults, max_children, max_occupancy, beds, size_sqm, base_price, sale_price, is_published, is_sample, sort) values (${t.slug}, ${j({ en: t.en })}, ${j({ en: t.sum })}, ${j({ en: "This category is invented for demonstration. The hotel will replace it with its real rooms, photographs and prices before the website opens." })}, ${t.a}, ${t.c}, ${t.o}, ${t.beds}, ${t.size}, ${t.price}, ${t.sale}, true, true, ${i}) returning id`;
  ids.push(r.id);
  await sql`insert into room_type_amenities select ${r.id}, id from room_amenities where key = any(${t.am})`;
  for (let k = 0; k < t.n; k++) { const number = `${i + 1}${String(k + 1).padStart(2, "0")}`; rooms.push({ type: i, number, id: (await sql`insert into rooms (number, floor, room_type_id) values (${number}, ${i + 1}, ${r.id}) returning id`)[0].id }); }
}
await sql`insert into fx_rates (currency, etb_per_unit) values ('USD', 150)`;
await sql`insert into coupons (code, description, kind, value, min_nights) values ('SAMPLE10', 'Demo code: 10% off two nights or more', 'percent', 10, 2)`;
await sql`insert into promotions (title, body, coupon_id, is_published) select ${j({ en: "Stay two nights, save ten percent (sample)" })}, ${j({ en: "A sample offer that shows how promotions work. Use the code when you book two nights or more." })}, id, true from coupons where code = 'SAMPLE10'`;
const [corp] = await sql`insert into corporate_accounts (name, contact_name, discount_percent) values ('Demo Company PLC', 'Demo contact', 12) returning id`;

const first = ["Abel", "Hana", "Samuel", "Meron", "Daniel", "Sara", "Elias", "Ruth", "Tesfaye", "Liya", "Anna", "Marco", "Julia", "Peter", "Aster", "Nahom"], last = ["Bekele", "Tadesse", "Alemu", "Girma", "Haile", "Mekonnen", "Weber", "Rossi", "Martin", "Demo"];
const bill = { vatPercent: 15, servicePercent: 10, pricesIncludeTax: false }, guests: string[] = [];
for (let i = 0; i < 46; i++) guests.push((await sql`insert into guests (full_name, email, phone, nationality, is_vip) values (${`${pick(first)} ${pick(last)}`}, ${`guest${i + 1}@demo.example`}, ${`+2519000${String(10000 + i)}`}, ${pick(["Ethiopia", "Ethiopia", "Germany", "Italy", "Kenya", "United States"])}, ${i % 15 === 3}) returning id`)[0].id);
let seq = 0;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
for (const room of rooms) {
  let d = addDays(T, -75 + Math.floor(rnd() * 5));
  while (d < addDays(T, 40)) {
    const nights = 1 + Math.floor(rnd() * 4), out = addDays(d, nights), dow = new Date(d + "T00:00Z").getUTCDay();
    const ahead = Date.parse(d) - Date.parse(T), chance = ahead > 0 ? 0.55 - ahead / 86400000 / 70 : dow === 5 || dow === 6 ? 0.72 : 0.5;
    if (rnd() > chance) { d = addDays(d, 1); continue; }
    const type = types[room.type], price = round2(type.sale ?? type.price), nightly = eachNight(d, out).map((date) => ({ date, price, rate: "Standard" }));
    const b = breakdown(D(price).times(nights), 0, bill), r = rnd();
    const status = out < T || (out === T && r < 0.5) ? (r < 0.07 ? "cancelled" : r < 0.1 ? "no_show" : "checked_out") : d < T ? "checked_in" : d === T ? (r < 0.4 ? "checked_in" : "confirmed") : r < 0.12 ? "pending" : "confirmed";
    const live = !["cancelled", "no_show"].includes(status), lead = 1 + Math.floor(rnd() * 16), created = addDays(d, -lead) < T ? addDays(d, -lead) : addDays(T, -Math.floor(rnd() * 21));
    const at = `${created > T ? T : created}T0${6 + Math.floor(rnd() * 3)}:15:00+03:00`, method = pick(["chapa", "chapa", "telebirr", "cash", "cash", "bank_transfer", "cbe_birr"]), g = pick(guests);
    const ref = "AIH-DEM" + alphabet[Math.floor(seq / 576) % 24] + alphabet[Math.floor(seq / 24) % 24] + alphabet[seq++ % 24];
    const [res] = await sql`insert into reservations (ref, access_hash, guest_id, source, status, check_in, check_out, adults, children, subtotal, discount, service_charge, tax, total, rate_snapshot, payment_method, hold_expires_at, created_at, cancelled_at, cancel_reason)
      values (${ref}, ${sha256(token())}, ${g}, ${pick(["web", "web", "walk_in", "phone"])}, ${status}, ${d}, ${out}, ${1 + Math.floor(rnd() * 2)}, 0, ${b.subtotal}, 0, ${b.service}, ${b.tax}, ${b.total}, ${j({ nightly, billing: bill })}, ${status === "pending" ? "cash" : method}, ${status === "pending" ? addDays(T, 2) + "T09:00:00+03:00" : null}, ${at}, ${live ? null : at}, ${live ? null : "Demo"}) returning id`;
    await sql`insert into reservation_rooms (reservation_id, room_type_id, room_id, check_in, check_out, nightly, amount, active) values (${res.id}, ${ids[room.type]}, ${room.id}, ${d}, ${out}, ${j(nightly)}, ${b.subtotal}, ${live})`;
    if (live && status !== "pending" && (status === "checked_out" || rnd() < 0.72)) await sql`insert into payments (tx_ref, reservation_id, method, status, amount, amount_etb, created_at, paid_at, provider_ref) values (${"DEMO-" + ref}, ${res.id}, ${method}, 'succeeded', ${b.total}, ${b.total}, ${at}, ${at}, ${"DEMO-" + ref})`;
    if (["checked_in", "checked_out"].includes(status)) await sql`insert into check_ins (reservation_id, at, by_user, id_verified) values (${res.id}, ${d + "T14:30:00+03:00"}, ${by}, true)`;
    if (status === "checked_out") await sql`insert into check_outs (reservation_id, at, by_user) values (${res.id}, ${out + "T09:30:00+03:00"}, ${by})`;
    if (status === "checked_in") await sql`update rooms set housekeeping = 'clean' where id = ${room.id}`;
    d = live ? out : addDays(d, 1);
  }
}
const free = (await sql`select r.id from rooms r where not exists (select 1 from room_calendar c where c.room_id = r.id and c.during @> ${T}::date) order by number`).map((r) => r.id);
if (free[0]) { await sql`update rooms set housekeeping = 'dirty' where id = ${free[0]}`; await sql`insert into housekeeping_tasks (room_id, kind, priority, assigned_to) values (${free[0]}, 'checkout_clean', 'high', ${emp[3]})`; }
if (free[1]) { await sql`update rooms set housekeeping = 'in_progress' where id = ${free[1]}`; await sql`insert into housekeeping_tasks (room_id, kind, assigned_to, status, started_at) values (${free[1]}, 'stayover', ${emp[3]}, 'in_progress', now())`; }
if (free[2]) { await sql`update rooms set housekeeping = 'inspected' where id = ${free[2]}`; await sql`insert into maintenance_requests (room_id, title, priority, reported_by) values (${free[2]}, 'Shower tap drips', 'normal', ${by})`; }
for (const [k, d] of [["airport_pickup", "Landing in the afternoon, two people."], ["late_checkout", "Could we keep the room until 15:00?"]]) await sql`insert into guest_requests (reservation_id, kind, details) select id, ${k}, ${d} from reservations where status in ('confirmed','checked_in') order by random() limit 1`;
await sql`insert into reviews (reservation_id, rating, title, body, status) select id, 5, 'Sample review', 'Invented text that shows where a verified review would appear.', 'pending' from reservations where status = 'checked_out' limit 1`;

const menu: [string, string, string][] = [["Breakfast", "ቁርስ", "Ciree"], ["Main dishes", "ዋና ምግቦች", "Nyaata guddaa"], ["Coffee and drinks", "ቡናና መጠጦች", "Bunaa fi dhugaatii"]];
const cats: string[] = [];
for (const [i, [en, am, om]] of menu.entries()) cats.push((await sql`insert into menu_categories (name, sort) values (${j({ en, am, om })}, ${i}) returning id`)[0].id);
const dishes: [number, string, string, string, string, string, boolean][] = [[0, "Ful", "ፉል", "Stewed beans with oil, onion and green pepper", "180", "kitchen", true], [0, "Firfir", "ፍርፍር", "Injera torn into spiced sauce", "220", "kitchen", false], [1, "Shiro", "ሽሮ", "Smooth chickpea stew on injera", "260", "kitchen", true], [1, "Beyaynetu", "በያይነቱ", "A fasting platter of vegetables and lentils", "320", "kitchen", true], [1, "Tibs", "ጥብስ", "Pan-fried beef with rosemary and onion", "480", "kitchen", false], [1, "Doro wat", "ዶሮ ወጥ", "Slow-cooked chicken stew with egg", "560", "kitchen", false], [2, "Jebena coffee", "የጀበና ቡና", "Poured from the clay pot", "60", "coffee", true], [2, "Macchiato", "ማኪያቶ", "Espresso marked with milk", "70", "coffee", false], [2, "Spris", "ስፕሪስ", "Layered fresh fruit juice", "150", "bar", true]];
const items: any[] = [];
for (const [i, [c, en, am, desc, p, st, f]] of dishes.entries()) items.push((await sql`insert into menu_items (category_id, name, description, price, station, is_fasting, is_published, is_sample, sort) values (${cats[c]}, ${j({ en, am })}, ${j({ en: desc })}, ${p}, ${st}, ${f}, true, true, ${i}) returning id, price, station`)[0], );
const tables: string[] = [];
for (let i = 1; i <= 8; i++) tables.push((await sql`insert into restaurant_tables (name, seats) values (${"T" + i}, ${i % 3 ? 4 : 6}) returning id`)[0].id);
for (let i = 0; i < 90; i++) {
  const day = addDays(T, -Math.floor(rnd() * 60)), at = `${day}T0${7 + Math.floor(rnd() * 2)}:20:00+03:00`, open = i < 3, lines = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => ({ k: Math.floor(rnd() * items.length), q: 1 + Math.floor(rnd() * 2) }));
  const b = breakdown(lines.reduce((a, l) => a.plus(D(items[l.k].price).times(l.q)), D(0)), 0, bill);
  const [o] = await sql`insert into restaurant_orders (type, table_id, status, subtotal, service_charge, tax, total, opened_by, opened_at, closed_at) values ('dine_in', ${tables[i % 8]}, ${open ? "in_kitchen" : "paid"}, ${b.subtotal}, ${b.service}, ${b.tax}, ${b.total}, ${users.restaurant_staff}, ${open ? new Date() : at}, ${open ? null : at}) returning id`;
  for (const l of lines) await sql`insert into restaurant_order_items (order_id, menu_item_id, name, qty, unit_price, station, status, sent_at) values (${o.id}, ${items[l.k].id}, ${dishes[l.k][1]}, ${l.q}, ${items[l.k].price}, ${items[l.k].station}, ${open ? "new" : "served"}, now())`;
  if (!open) await sql`insert into payments (tx_ref, order_id, method, status, amount, amount_etb, created_at, paid_at) values (${"DEMO-O" + i}, ${o.id}, ${pick(["cash", "cash", "cbe_birr"])}, 'succeeded', ${b.total}, ${b.total}, ${at}, ${at})`;
}
const [sup] = await sql`insert into suppliers (name, contact_name, supplies) values ('Demo Market Supplier', 'Demo contact', 'Food and drinks') returning id`;
for (const [sku, n, c, u, q, r, cost] of [["F-001", "Teff flour", "food", "kg", 80, 25, 120], ["F-002", "Chickpea flour", "food", "kg", 9, 10, 95], ["B-001", "Green coffee", "beverage", "kg", 14, 5, 420], ["B-002", "Bottled water", "beverage", "pc", 210, 60, 18], ["C-001", "Laundry soap", "cleaning", "kg", 22, 8, 110], ["T-001", "Guest soap", "toiletries", "pc", 40, 60, 12], ["L-001", "Bath towel", "linen", "pc", 64, 40, 380], ["M-001", "LED bulb", "maintenance", "pc", 18, 6, 90]] as const) {
  const [x] = await sql`insert into inventory_items (sku, name, category, unit, on_hand, reorder_level, unit_cost, supplier_id) values (${sku}, ${n}, ${c}, ${u}, ${q}, ${r}, ${cost}, ${sup.id}) returning id`;
  await sql`insert into inventory_batches (item_id, remaining, expires_on) values (${x.id}, ${q}, ${c === "food" ? addDays(T, 12) : null})`;
  await sql`insert into inventory_movements (item_id, kind, qty, balance_after, note) values (${x.id}, 'receive', ${q}, ${q}, 'Opening stock (demo)')`;
}
for (let i = 0; i < 26; i++) { const [c, d, a] = pick([["supplies", "Kitchen supplies", 4200], ["utilities", "Electricity", 9800], ["maintenance", "Plumbing parts", 2600], ["transport", "Fuel", 3400], ["payroll", "Weekly wages", 21000], ["marketing", "Printed flyers", 1800]] as const); await sql`insert into expenses (spent_on, category, description, amount, paid_from, recorded_by) values (${addDays(T, -i * 6)}, ${c}, ${d + " (demo)"}, ${a}, ${i % 2 ? "bank" : "cash"}, ${users.accountant})`; }
const [camp] = await sql`insert into marketing_campaigns (name, goal, status, starts_on, ends_on) values ('Demo season campaign', 'Show how the calendar works', 'active', ${T}, ${addDays(T, 45)}) returning id`;
const [img] = await sql`select id from media_assets where kind = 'image' order by created_at limit 1`;
for (const [d, t, p, st] of [[2, "Weekend in Jinka", ["instagram", "facebook"], "scheduled"], [6, "Three rounds of coffee", ["instagram", "tiktok"], "draft"], [11, "The road to Key Afer", ["facebook", "youtube"], "scheduled"], [-3, "Good morning, Jinka", ["facebook"], "published"]] as const) await sql`insert into marketing_posts (campaign_id, platforms, title, caption, media_id, scheduled_at, status) values (${camp.id}, ${p as unknown as string[]}, ${t}, ${"Demo caption for " + t}, ${img?.id ?? null}, ${addDays(T, d) + "T09:00:00+03:00"}, ${st})`;
await sql`insert into inquiries (name, email, subject, message) values ('Demo visitor', 'visitor@demo.example', 'Group stay', 'We are eleven people travelling in the spring. Can you host us?')`;
console.log(`Demo data added: ${seq} bookings, ${rooms.length} rooms.\nSign in at /admin with receptionist@demo.example, accountant@demo.example, super.admin@demo.example and so on.\nPassword: ${pw}`);
await sql.end();
