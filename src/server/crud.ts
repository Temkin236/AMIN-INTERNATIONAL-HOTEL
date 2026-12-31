import { z } from "zod";
import { sql, tx, type Json } from "./db";
import { AppError, invalid, notFound } from "./errors";
import { audit, type Actor } from "./audit";
import { can, type SessionUser } from "./auth";
import { resource, type Field, type Resource } from "@/lib/resources";
import { isDate } from "@/lib/dates";

export function pick(key: string, user: SessionUser, need: "view" | "edit"): Resource {
  const r = resource(key);
  if (!r) throw notFound("Section");
  if (!(need === "edit" ? can(user, r.edit) : r.view.some((p) => can(user, p)) || can(user, r.edit))) throw new AppError(403, "forbidden", "Your role does not allow this.");
  return r;
}
const empty = (v: unknown) => (v === "" || v === undefined ? null : v);
const i18n = z.object({ en: z.string().trim().default(""), am: z.string().trim().default(""), om: z.string().trim().default("") });
function rule(x: Field): z.ZodType {
  const num = (dp: number) => z.preprocess((v) => (empty(v) === null ? null : String(v)), z.string().regex(new RegExp(`^${x.signed ? "-?" : ""}\\d{1,12}(\\.\\d{1,${dp}})?$`), "Enter a valid number").refine((v) => x.min === undefined || Number(v) >= x.min, `Must be at least ${x.min}`).nullable());
  const base: z.ZodType = {
    text: () => z.preprocess(empty, z.string().trim().max(300).nullable()), area: () => z.preprocess(empty, z.string().trim().max(8000).nullable()), email: () => z.preprocess(empty, z.email("Enter a valid email").nullable()),
    int: () => z.preprocess((v) => (empty(v) === null ? null : Number(v)), z.number("Enter a whole number").int("Enter a whole number").min(x.min ?? 0, `Must be at least ${x.min ?? 0}`).max(1e6).nullable()), money: () => num(2), decimal: () => num(5),
    date: () => z.preprocess(empty, z.string().refine(isDate, "Choose a valid date").nullable()), datetime: () => z.preprocess(empty, z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Choose a valid time").nullable()),
    bool: () => z.boolean(), select: () => z.preprocess(empty, z.enum(x.options as [string, ...string[]]).nullable()), ref: () => z.preprocess(empty, z.union([z.uuid(), z.coerce.number().int()]).nullable()),
    i18n: () => i18n, i18narea: () => i18n, many: () => z.array(z.union([z.uuid(), z.coerce.number().int()])),
  }[x.type]();
  return x.required ? base.refine((v) => v !== null && !(x.type.startsWith("i18n") && !(v as { en: string }).en), "This is required") : base;
}
export function validate(r: Resource, input: unknown, partial: boolean) {
  const fields = r.fields.filter((x) => !x.readOnly);
  const shape = Object.fromEntries(fields.map((x) => [x.key, partial ? rule(x).optional() : rule(x)]));
  const src = { ...(input as Record<string, unknown>) };
  if (!partial) for (const x of fields) if (src[x.key] === undefined) src[x.key] = x.def ?? (x.type === "bool" ? false : x.type === "many" ? [] : x.type.startsWith("i18n") ? {} : "");
  const out = z.object(shape).parse(src) as Record<string, any>;
  for (const k of Object.keys(out)) if (!(k in src)) delete out[k];
  // A column with a database default must not be sent as null when the form left it blank.
  for (const x of fields) if (out[x.key] === null && ["text", "area", "int"].includes(x.type) && !["phone", "email", "tin", "emergency_contact", "max_uses", "capacity"].includes(x.key)) out[x.key] = x.type === "int" ? (x.def ?? 0) : "";
  return out;
}
const isJson = (x: Field) => x.type.startsWith("i18n");

export async function list(r: Resource, user: SessionUser, limit = 500) {
  const many = r.fields.filter((x) => x.type === "many");
  const rows = await sql`select * from ${sql(r.table)} order by ${sql.unsafe(r.order)} limit ${limit}`;
  const out = rows.map((x) => ({ ...x })) as Record<string, any>[];
  for (const m of many) {
    const links = await sql`select ${sql(m.many!.own)} as own, ${sql(m.many!.other)} as other from ${sql(m.many!.table)}`;
    for (const o of out) o[m.key] = links.filter((l) => l.own === o.id).map((l) => l.other);
  }
  // A housekeeping manager needs names to hand out work, not colleagues' private details.
  if (r.key === "employees" && !can(user, "staff.view")) for (const o of out) for (const k of ["notes", "emergency_contact", "phone", "email"]) delete o[k];
  return out;
}
export async function options(key: string): Promise<{ id: string | number; label: string }[]> {
  if (key === "media") return (await sql`select id, title, origin, path from media_assets where kind = 'image' and origin <> 'private' order by origin, created_at desc limit 400`).map((m) => ({ id: m.id, label: `${m.title || "Untitled"}${m.origin === "hotel" ? "" : ` (${m.origin})`}` }));
  const r = resource(key)!;
  return (await sql`select id, ${sql.unsafe(r.label)} as label from ${sql(r.table)} order by ${sql.unsafe(r.order)} limit 1000`) as unknown as { id: string; label: string }[];
}
export async function refOptions(r: Resource) {
  const keys = [...new Set(r.fields.filter((x) => x.ref).map((x) => x.ref!))];
  return Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await options(k)] as const)));
}

export async function save(r: Resource, id: string | null, input: unknown, actor: Actor) {
  if (id ? !r.update : !r.create) throw new AppError(405, "read_only", `A ${r.one} cannot be ${id ? "edited" : "added"} here.`);
  const data = validate(r, input, !!id);
  if (r.key === "experiences" && data.is_published) {
    const op = data.operator_id ?? (id ? (await sql`select operator_id from experiences where id = ${id}`)[0]?.operator_id : null);
    if (!(await sql`select 1 from tour_operators where id = ${op ?? null} and is_verified`).length) throw invalid("Verify the operator before publishing.", { is_published: "The operator is not verified yet." });
  }
  return tx(async (t) => {
    const cols: Record<string, any> = {};
    for (const x of r.fields) if (x.key in data && x.type !== "many") cols[x.key] = isJson(x) ? t.json(data[x.key] as Json) : data[x.key];
    let rowId = id;
    if (id) {
      const [before] = await t`select * from ${t(r.table)} where id = ${id} for update`;
      if (!before) throw notFound();
      if (Object.keys(cols).length) await t`update ${t(r.table)} set ${t(cols)} where id = ${id}`;
      const changed = Object.fromEntries(Object.keys(cols).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(data[k])).map((k) => [k, { from: before[k], to: data[k] }]));
      await audit(actor, "update", r.key, id, changed, t);
    } else {
      if (r.stamp) cols[r.stamp] = actor.id;
      const [row] = await t`insert into ${t(r.table)} ${t(cols)} returning id`;
      rowId = String(row.id);
      await audit(actor, "create", r.key, rowId, data, t);
    }
    for (const x of r.fields) if (x.type === "many" && x.key in data) {
      const m = x.many!;
      await t`delete from ${t(m.table)} where ${t(m.own)} = ${rowId}`;
      for (const [i, other] of (data[x.key] as string[]).entries()) await t`insert into ${t(m.table)} ${t(m.table === "room_images" ? { [m.own]: rowId, [m.other]: other, sort: i } : { [m.own]: rowId, [m.other]: other })}`;
    }
    return { id: rowId };
  });
}
export async function remove(r: Resource, id: string, actor: Actor) {
  if (!r.remove) throw new AppError(405, "read_only", `A ${r.one} cannot be deleted.`);
  const [row] = await sql`delete from ${sql(r.table)} where id = ${id} returning *`;
  if (!row) throw notFound();
  await audit(actor, "delete", r.key, id, row);
}
