import postgres from "postgres";

const globalForDb = globalThis as unknown as { __sql?: postgres.Sql };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See docs/ENVIRONMENT.md.");
  const pooled = /pooler\.supabase\.com:6543|pgbouncer=true/.test(url);
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL ?? 10),
    // Supabase's transaction pooler has no prepared statements, and never answers when several queries share a connection at once.
    // The time limit turns a stalled connection into an error and a fresh connection, instead of a page that hangs.
    ...(pooled ? { prepare: false, max_pipeline: 1, query_timeout: 20 } : {}),
    idle_timeout: 30,
    // The hotel works in one time zone; "today" must mean today in Jinka.
    connection: { TimeZone: "Africa/Addis_Ababa" },
    types: {
      // Keep DATE columns as plain YYYY-MM-DD strings; JS Date would shift them.
      date: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v },
    },
    onnotice: () => {},
  });
}

/** Lazily connected so that `next build` never needs a database. */
export const sql: postgres.Sql = new Proxy((() => {}) as unknown as postgres.Sql, {
  apply: (_t, _s, args) => Reflect.apply((globalForDb.__sql ??= connect()) as never, undefined, args),
  get: (_t, prop) => Reflect.get((globalForDb.__sql ??= connect()) as object, prop),
});

export type Tx = postgres.TransactionSql | postgres.Sql;
export type Json = postgres.JSONValue;
export const tx = <T>(fn: (t: postgres.TransactionSql) => Promise<T>) => sql.begin(fn) as Promise<T>;
