import { randomInt, randomUUID } from "node:crypto";
import "@/server/api";
import { dispatch } from "@/server/endpoint";
import { sql } from "@/server/db";
import { sha256, token } from "@/server/auth";
import { addDays, today } from "@/lib/dates";
export { sql };
export const day = (n: number) => addDays(today(), n);
type Opt = { as?: string; headers?: Record<string, string>; raw?: string; origin?: string | null };
/** Calls the real API entry point: routing, origin check, sign-in, permission, validation and handler. */
export async function api(method: string, path: string, body?: unknown, o: Opt = {}) {
  const url = new URL("http://hotel.test/api/v1" + path), h = new Headers({ host: "hotel.test", "content-type": "application/json", "x-forwarded-for": `10.${randomInt(255)}.${randomInt(255)}.${randomInt(255)}`, ...o.headers });
  if (o.origin !== null) h.set("origin", o.origin ?? "http://hotel.test");
  if (o.as) h.set("cookie", `aih_session=${o.as}`);
  const res = await dispatch(new Request(url, { method, headers: h, body: method === "GET" ? undefined : o.raw ?? JSON.stringify(body ?? {}) }), url.pathname.replace("/api/v1/", "").split("/").map(decodeURIComponent));
  const text = await res.text(); let data: any = text; try { data = JSON.parse(text); } catch { /* CSV */ }
  return { status: res.status, data, headers: res.headers };
}
const made: Record<string, Promise<string>> = {};
/** A session for a login with this role. */
export const as = (role: string) => (made[role] ??= (async () => {
  const [u] = await sql`insert into users (email, full_name, password_hash, kind, role_key) values (${role + "-" + randomUUID().slice(0, 8) + "@test.example"}, ${role}, 'x$x$x', 'staff', ${role}) returning id`;
  await sql`insert into employees (employee_no, full_name, user_id, department_id) values (${'T-' + role}, ${role}, ${u.id}, (select min(id) from departments)) on conflict (employee_no) do update set user_id = excluded.user_id`;
  const t = token(); await sql`insert into sessions (token_hash, user_id, expires_at) values (${sha256(t)}, ${u.id}, now() + interval '1 hour')`; return t;
})());
export async function category(rooms: number, price = "1000.00", extra: Record<string, unknown> = {}) {
  const k = randomUUID().slice(0, 8);
  const [t] = await sql`insert into room_types ${sql({ slug: "t-" + k, name: sql.json({ en: "Test " + k }) as any, base_price: price, max_adults: 2, max_children: 2, max_occupancy: 3, is_published: true, ...extra } as any)} returning id`;
  const ids: string[] = [];
  for (let i = 0; i < rooms; i++) ids.push((await sql`insert into rooms (number, room_type_id, floor, housekeeping) values (${`${k}-${i}`}, ${t.id}, 1, 'clean') returning id`)[0].id);
  return { id: t.id as string, rooms: ids };
}
export const web = (typeId: string, a: number, b: number, o: Record<string, unknown> = {}) => ({ checkIn: day(a), checkOut: day(b), adults: 1, roomTypeId: typeId, guest: { fullName: "Test Guest", email: "guest@test.example", phone: "+251911000000" }, paymentMethod: "sandbox", acceptTerms: true, ...o });
export const desk = (typeId: string, a: number, b: number, o: Record<string, unknown> = {}) => ({ checkIn: day(a), checkOut: day(b), adults: 1, roomTypeId: typeId, source: "walk_in", guest: { fullName: "Walk In", phone: "+251922000000" }, paymentMethod: "cash", ...o });
export const byRef = async (ref: string) => (await sql`select r.*, b.paid, b.balance, b.due, b.payment_status from reservations r join reservation_balances b on b.reservation_id = r.id where ref = ${ref}`)[0];
