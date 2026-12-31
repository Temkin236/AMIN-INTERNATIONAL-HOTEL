import { execFileSync } from "node:child_process";
import postgres from "postgres";
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://hotel:hotel@localhost:5432/hotel_test";
  const sql = postgres(url, { onnotice: () => {} });
  await sql`drop schema public cascade`; await sql`create schema public`; await sql.end();
  const env = { ...process.env, DATABASE_URL: url };
  for (const s of ["migrate", "seed"]) execFileSync("npx", ["tsx", `scripts/${s}.ts`], { env, stdio: "pipe" });
}
