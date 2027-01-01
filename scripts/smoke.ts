import "./env";
import { spawn } from "node:child_process";
import { sql, tx } from "../src/server/db";
import { addDays, today } from "../src/lib/dates";
/** Starts the finished build, opens its pages against the real database and stops with an error if any is slow or broken. On a demonstration copy it also signs in and out with each sample staff account. */
const PORT = 4123, base = `http://127.0.0.1:${PORT}`, LIMIT = 25_000, bad: string[] = [], t0 = Date.now();
const undo = new Error("undo");
const [{ tz, st, src, up }] = await sql`select current_setting('TimeZone') as tz, current_setting('statement_timeout') as st, (select source from pg_settings where name = 'statement_timeout') as src, (select now() - backend_start from pg_stat_activity where pid = pg_backend_pid())::text as up`;
console.log(`database: time zone ${tz}, statement limit ${st} (${src}), connection open for ${up}`); if (tz !== "Africa/Addis_Ababa") bad.push("time zone is " + tz);
await tx(async (t) => {
  await t`select pg_advisory_xact_lock(hashtextextended(${"smoke"}, 0))`;
  const [g] = await t`insert into guests (full_name, email) values (${"Smoke test"}, ${"smoke@demo.example"}) returning id`;
  await t`select id from guests where id = ${g.id}`; throw undo;
}).catch((e) => { if (e !== undo) bad.push(`transaction: ${e.message} after ${Date.now() - t0} ms`); });
await sql.end();

const app = spawn("npx", ["next", "start", "-p", String(PORT)], { stdio: ["ignore", "ignore", "inherit"], detached: true });
const open = async (p: string) => { const t = Date.now(); try { const r = await fetch(base + p, { redirect: "manual", signal: AbortSignal.timeout(LIMIT) }), body = await r.text(); console.log(r.status, `${Date.now() - t} ms`, p); if (r.status !== 200) bad.push(`${p}: ${r.status} ${r.headers.get("location") ?? ""}`); return body; } catch (e) { bad.push(`${p}: ${(e as Error).message} ${(e as any).cause ?? ""}`); return ""; } };
for (let i = 0; i < 40; i++) { if (await fetch(base + "/icon.svg").then(() => true, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
const a = addDays(today(), 7), b = addDays(today(), 9), stay = `checkIn=${a}&checkOut=${b}&adults=2&children=0&rooms=1`;
await open("/api/health"); await open("/");
await Promise.all(["/", "/am", "/om", "/about", "/rooms", "/restaurant", "/facilities", "/discover", "/gallery", "/contact", "/credits", `/book?${stay}`, `/api/v1/availability?${stay}`, "/admin/login", "/sitemap.xml"].map(open));
const slug = (await open("/rooms")).match(/href="(\/rooms\/[a-z0-9-]+)"/)?.[1]; if (slug) await open(slug);
if (process.env.ALLOW_DEMO === "1" && process.env.DEMO_PASSWORD) {
  const post = (path: string, body: object, cookie = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(body), signal: AbortSignal.timeout(LIMIT) });
  for (const role of ["super.admin", "owner", "general.manager", "receptionist", "accountant", "housekeeping.manager", "housekeeping.staff", "restaurant.manager", "restaurant.staff", "inventory.manager"]) try {
    const r = await post("/api/v1/auth/login", { email: `${role}@demo.example`, password: process.env.DEMO_PASSWORD }), cookie = /aih_session=[^;]+/.exec(r.headers.get("set-cookie") ?? "")?.[0];
    if (r.status !== 200 || !cookie) { bad.push(`sign in as ${role}: ${r.status}`); continue; }
    const page = await fetch(base + "/admin", { headers: { cookie }, redirect: "manual", signal: AbortSignal.timeout(LIMIT) }), to = page.headers.get("location") ?? "";
    console.log("signed in as", role, page.status, to); if (page.status !== 200 && (!to || to.includes("/login"))) bad.push(`admin page as ${role}: ${page.status} ${to}`);
    await post("/api/v1/auth/logout", {}, cookie);
  } catch (e) { bad.push(`sign in as ${role}: ${(e as Error).message}`); }
}
try { process.kill(-app.pid!); } catch { /* already gone */ }
console.log(bad.length ? `Smoke test failed:\n${bad.join("\n")}` : `Smoke test passed in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(bad.length ? 1 : 0);
