import { z } from "zod";
import { can, rateLimit, SESSION_COOKIE, userFromToken, type SessionUser } from "./auth";
import { reportError, type Actor } from "./audit";
import { AppError } from "./errors";
import type { Permission } from "@/lib/permissions";

export interface Ctx<B = unknown> { body: B; params: Record<string, string>; query: URLSearchParams; user: SessionUser; ip: string; req: Request; actor: Actor }
type Auth = "public" | "guest" | "staff" | Permission | Permission[];
export interface Endpoint { method: "GET" | "POST" | "PATCH" | "DELETE"; path: string; tag: string; summary: string; auth: Auth; body?: z.ZodType; rate?: [number, number]; external?: boolean; handler: (c: Ctx<any>) => Promise<unknown> }

export const endpoints: Endpoint[] = [];
export function endpoint<S extends z.ZodType>(def: Omit<Endpoint, "handler" | "body"> & { body?: S; handler: (c: Ctx<z.output<S>>) => Promise<unknown> }) { endpoints.push(def as Endpoint); }

function match(path: string, parts: string[]) {
  const p = path.split("/").filter(Boolean);
  if (p.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) { if (p[i][0] === ":") params[p[i].slice(1)] = parts[i]; else if (p[i] !== parts[i]) return null; }
  return params;
}
const json = (status: number, data: unknown, headers?: HeadersInit) => Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
export const clientIp = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";

function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try { ok = !!origin && new URL(origin).host === host; } catch { /* malformed origin stays refused */ }
  if (!ok) throw new AppError(403, "cross_site", "This request did not come from the hotel's website.");
}

export async function dispatch(req: Request, parts: string[]): Promise<Response> {
  const url = new URL(req.url);
  try {
    let hit: Endpoint | undefined, params: Record<string, string> = {}, pathExists = false;
    for (const e of endpoints) { const m = match(e.path, parts); if (!m) continue; pathExists = true; if (e.method === req.method) { hit = e; params = m; break; } }
    if (!hit) throw new AppError(pathExists ? 405 : 404, pathExists ? "method_not_allowed" : "not_found", "There is nothing here.");
    const ip = clientIp(req.headers);
    if (hit.rate) await rateLimit(`${hit.method} ${hit.path} ${ip}`, ...hit.rate);
    if (hit.method !== "GET" && !hit.external) assertSameOrigin(req);

    const jar = Object.fromEntries((req.headers.get("cookie") ?? "").split(/;\s*/).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));
    const user = await userFromToken(jar[SESSION_COOKIE]);
    if (hit.auth !== "public") {
      if (!user) throw new AppError(401, "signed_out", "Please sign in.");
      const allowed = hit.auth === "guest" ? user.kind === "guest" : hit.auth === "staff" ? user.kind === "staff" : [hit.auth].flat().some((p) => can(user, p as Permission));
      if (!allowed) throw new AppError(403, "forbidden", "Your role does not allow this.");
      if (user.mustChangePassword && !hit.path.startsWith("/auth/")) throw new AppError(403, "change_password", "Choose a new password first.");
    }
    for (const [k, v] of Object.entries(params)) if (/^id$|Id$/.test(k) && !z.uuid().safeParse(v).success) throw new AppError(404, "not_found", "Record was not found.");
    let body: unknown;
    if (hit.body) {
      const raw = await req.json().catch(() => { throw new AppError(400, "bad_json", "The request body is not valid JSON."); });
      body = hit.body.parse(raw);
    }
    const out = await hit.handler({ body, params, query: url.searchParams, user: user as SessionUser, ip, req, actor: { id: user?.id ?? null, label: user?.name ?? "website visitor", ip } });
    return out instanceof Response ? out : json(200, out ?? { ok: true });
  } catch (e) {
    if (e instanceof AppError) return json(e.status, { error: e.code, message: e.message, fields: e.fields });
    if (e instanceof z.ZodError) {
      const fields: Record<string, string> = {};
      for (const i of e.issues) fields[i.path.join(".") || "_"] ??= i.message;
      return json(422, { error: "invalid", message: "Please check the highlighted fields.", fields });
    }
    const pg = e as { code?: string; constraint_name?: string };
    if (pg.code === "23P01") return json(409, { error: "overlap", message: pg.constraint_name === "room_no_overlap" ? "That room is already taken for some of those dates." : "That overlaps with an existing entry." });
    if (pg.code === "23505") return json(409, { error: "duplicate", message: "A record with the same unique value already exists." });
    if (pg.code === "23503") return json(409, { error: "in_use", message: "This is linked to other records, so it cannot be removed or changed that way." });
    if (pg.code === "23514" || pg.code === "22P02" || pg.code === "22003" || pg.code === "22007") return json(422, { error: "invalid", message: "One of the values is not allowed." });
    await reportError(`api ${req.method} /${parts.join("/")}`, e);
    return json(500, { error: "server", message: "Something went wrong on our side. Please try again." });
  }
}
