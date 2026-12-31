import "./env";
import { readdirSync, readFileSync } from "node:fs";
import { sql } from "../src/server/db";
/** Applies every file in db/migrations once, in order, each inside its own transaction. */
await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
await sql`alter table schema_migrations enable row level security`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
let n = 0;
for (const f of readdirSync("db/migrations").filter((x) => x.endsWith(".sql")).sort()) {
  if (done.has(f)) continue;
  await sql.begin(async (t) => { await t`select pg_advisory_xact_lock(8264000)`; if ((await t`select 1 from schema_migrations where name = ${f}`).length) return; await t.unsafe(readFileSync(`db/migrations/${f}`, "utf8")); await t`insert into schema_migrations (name) values (${f})`; n++; });
  console.log("applied", f);
}
console.log(n ? `${n} migration(s) applied` : "database is up to date");
await sql.end();
