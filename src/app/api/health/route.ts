import { sql } from "@/server/db";
export const dynamic = "force-dynamic";
export const GET = () => sql`select 1`.then(() => Response.json({ ok: true }), () => Response.json({ ok: false }, { status: 503 }));
