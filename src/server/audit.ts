import { sql, type Json, type Tx } from "./db";
export interface Actor { id: string | null; label: string; ip?: string }
export const SYSTEM: Actor = { id: null, label: "system" };
export async function audit(actor: Actor, action: string, entity: string, entityId: string | null, detail: object = {}, t: Tx = sql) {
  await t`insert into audit_logs (actor_id, actor_label, action, entity, entity_id, detail, ip) values (${actor.id}, ${actor.label}, ${action}, ${entity}, ${entityId}, ${t.json(detail as Json)}, ${actor.ip ?? null})`;
}
export async function reportError(scope: string, e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  console.error(`[${scope}]`, err);
  await sql`insert into error_events (scope, message, detail) values (${scope}, ${err.message.slice(0, 500)}, ${(err.stack ?? "").slice(0, 4000)})`.catch(() => {});
  if (process.env.ERROR_WEBHOOK_URL) await fetch(process.env.ERROR_WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scope, message: err.message }) }).catch(() => {});
}
