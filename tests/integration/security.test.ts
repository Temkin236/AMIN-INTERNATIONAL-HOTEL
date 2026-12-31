import { describe, expect, it } from "vitest";
import { api, as, byRef, category, day, sql, web } from "./helpers";
import { endpoints } from "@/server/endpoint";
import { ROLES } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";
import { GET as cron } from "@/app/api/cron/route";

const nil = "00000000-0000-4000-8000-000000000000";
const fill = (p: string) => p.replace(":resource", "coupons").replace(/:(key)/, "hotel").replace(":name", "all").replace(":provider", "sandbox").replace(/:(id|rowId)/g, nil).replace(":ref", "AIH-NOPE22");
const gated = endpoints.filter((e) => !["public", "guest"].includes(e.auth as string));

describe("who may do what", () => {
  it(`refuses visitors on every protected endpoint`, async () => { expect(gated.length).toBeGreaterThan(50); for (const e of gated) expect((await api(e.method, fill(e.path))).status, `${e.method} ${e.path}`).toBe(401); });
  it("gives each role exactly its permissions, on every endpoint", async () => {
    let checks = 0;
    for (const r of ROLES) { const s = await as(r.key);
      for (const e of gated) { if (e.auth === "staff") continue; const may = [e.auth].flat().some((p) => (r.permissions as string[]).includes(p));
        if (may) continue; // allowed calls are exercised by the workflow tests
        const x = await api(e.method, fill(e.path), {}, { as: s }); expect(x.status, `${r.key} ${e.method} ${e.path}`).toBe(403); checks++; } }
    expect(checks).toBeGreaterThan(300);
  }, 60_000);
  it("applies the same rule to every managed list", async () => { for (const r of ROLES) { const s = await as(r.key); for (const x of RESOURCES) { const may = x.view.some((p) => r.permissions.includes(p)); expect((await api("GET", `/manage/${x.key}`, undefined, { as: s })).status, `${r.key} ${x.key}`).toBe(may ? 200 : 403); if (!r.permissions.includes(x.edit)) expect((await api("POST", `/manage/${x.key}`, {}, { as: s })).status, `${r.key} edit ${x.key}`).toBe(403); } } }, 60_000);
  it("shows a housekeeping manager names, not colleagues' private details", async () => { await as("owner"); await sql`update employees set notes = 'private', phone = '0911'`; const [a, b] = await Promise.all(["housekeeping_manager", "owner"].map(async (r) => (await api("GET", "/manage/employees", undefined, { as: await as(r) })).data.rows[0])); expect(a.full_name).toBeTruthy(); expect([a.notes, a.phone, a.emergency_contact]).toEqual([undefined, undefined, undefined]); expect(b.notes).toBe("private"); });
  it("keeps guests out of staff tools", async () => { const r = await api("POST", "/auth/register", { fullName: "Guest One", email: `g${Date.now()}@test.example`, password: "sunny-morning-9" }); const s = /aih_session=([^;]+)/.exec(r.headers.get("set-cookie")!)![1]; for (const e of gated) expect((await api(e.method, fill(e.path), {}, { as: s })).status, e.path).toBe(403); });
  it("takes effect at once when a role changes", async () => { const s = await as("receptionist"), root = await as("super_admin"); const before = ROLES.find((r) => r.key === "receptionist")!.permissions; expect((await api("GET", "/reservations", undefined, { as: s })).status).toBe(200); await api("PATCH", "/roles/receptionist", { permissions: ["dashboard.view"] }, { as: root }); expect((await api("GET", "/reservations", undefined, { as: s })).status).toBe(403); await api("PATCH", "/roles/receptionist", { permissions: before }, { as: root }); expect((await api("GET", "/reservations", undefined, { as: s })).status).toBe(200); expect((await api("PATCH", "/roles/super_admin", { permissions: [] }, { as: root })).status).toBe(409); });
});

describe("attacks", () => {
  it("refuses writes from another site", async () => { for (const origin of ["https://evil.example", null, "null", "http://hotel.test.evil.example"]) expect((await api("POST", "/newsletter", { email: "a@b.example" }, { origin })).status, String(origin)).toBe(403); });
  it("treats SQL in any field as text", async () => {
    const s = await as("receptionist"), evil = ["' or 1=1 --", "'; drop table reservations; --", "%' union select password_hash from users --"];
    for (const q of evil) { const r = await api("GET", `/reservations?q=${encodeURIComponent(q)}&status=${encodeURIComponent(q)}&from=${encodeURIComponent(q)}`, undefined, { as: s }); expect(r.status).toBe(200); expect(r.data.rows ?? r.data).toHaveLength(0); expect((await api("GET", `/search?q=${encodeURIComponent(q)}`, undefined, { as: s })).status).toBe(200); expect((await api("POST", "/auth/login", { email: q, password: q })).status).toBe(422); }
    expect((await api("POST", "/manage/coupons", { code: evil[1], kind: "percent", value: "5", 'value"; drop table users; --': "1" }, { as: await as("owner") })).status).toBeLessThan(500); expect((await sql`select count(*)::int as n from users`)[0].n).toBeGreaterThan(0);
  });
  it("defuses spreadsheet formulas in exports", async () => { const c = await category(1); await api("POST", "/bookings", web(c.id, 5, 7, { guest: { fullName: "=HYPERLINK(1)", email: "x@test.example", phone: "+251911000000" } })); const r = await api("GET", "/exports/reservations", undefined, { as: await as("owner") }); expect(r.data).toContain("'=HYPERLINK(1)"); });
  it("locks an account after repeated wrong passwords, and gives the same answer for unknown emails", async () => {
    const email = `lock${Date.now()}@test.example`; await api("POST", "/auth/register", { fullName: "Lock Me", email, password: "sunny-morning-9" }); const unknown = await api("POST", "/auth/login", { email: "nobody@test.example", password: "wrong" });
    let last: any; for (let i = 0; i < 8; i++) { last = await api("POST", "/auth/login", { email, password: "wrong" }); expect(last.data).toEqual(unknown.data); } expect((await api("POST", "/auth/login", { email, password: "sunny-morning-9" })).status).toBe(429);
  }, 30_000);
  it("slows down floods from one address", async () => { const h = { "x-forwarded-for": "203.0.113.9" }; const r = []; for (let i = 0; i < 8; i++) r.push((await api("POST", "/inquiries", { name: "Bot Bot", email: "b@b.example", message: "hello hello" }, { headers: h })).status); expect(r.slice(0, 6).every((x) => x === 200)).toBe(true); expect(r.slice(6)).toEqual([429, 429]); });
  it("stores no plain passwords or session tokens", async () => { expect((await sql`select 1 from users where password_hash not like 'scrypt$%' and password_hash <> 'x$x$x'`).length).toBe(0); const s = await as("owner"); expect((await sql`select 1 from sessions where token_hash = ${s}`).length).toBe(0); });
  it("cannot rewrite the audit log", async () => { await expect(sql`update audit_logs set action = 'x'`).rejects.toThrow(); await expect(sql`delete from audit_logs`).rejects.toThrow(); });
  it("rejects files that are not what they claim", async () => { const s = await as("owner"); const up = async (bytes: Uint8Array, name: string) => { const f = new FormData(); f.set("file", new File([bytes as any], name, { type: "image/png" })); f.set("title", "x"); const { dispatch } = await import("@/server/endpoint"); return (await dispatch(new Request("http://hotel.test/api/v1/media", { method: "POST", body: f, headers: { host: "hotel.test", origin: "http://hotel.test", cookie: `aih_session=${s}` } }), ["media"])).status; }; expect(await up(new TextEncoder().encode("<script>alert(1)</script> padding"), "a.png")).toBe(422); });
  it("runs scheduled jobs only for the scheduler", async () => { expect((await cron(new Request("http://x/api/cron"))).status).toBe(401); expect((await cron(new Request("http://x/api/cron", { headers: { authorization: "Bearer nope" } }))).status).toBe(401); });
  it("hides internal errors", async () => { const r = await api("GET", "/manage/constructor", undefined, { as: await as("owner") }); expect(r.status).toBe(404); expect((await api("GET", "/nothing/here")).status).toBe(404); expect((await api("POST", "/bookings", null, { raw: "{bad" })).status).toBe(400); });
});
void byRef; void day;
