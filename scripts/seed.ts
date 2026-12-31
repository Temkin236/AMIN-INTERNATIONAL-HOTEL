import "./env";
import { sql } from "../src/server/db";
import { seed } from "../src/server/seed";
await seed();
console.log("Reference data is in place.");
await sql.end();
