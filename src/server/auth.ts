import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { sql } from "./db";
import { AppError, invalid } from "./errors";
import type { Permission } from "@/lib/permissions";

const scrypt = promisify(scryptCb) as (p: string, s: Buffer, l: number, o: object) => Promise<Buffer>;
const PARAMS = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
export const SESSION_COOKIE = "aih_session";
const STAFF_HOURS = 12, GUEST_DAYS = 30;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scrypt(pw.normalize("NFKC"), salt, 32, PARAMS)).toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  const got = await scrypt(pw.normalize("NFKC"), Buffer.from(salt, "base64"), 32, PARAMS);
  const want = Buffer.from(hash, "base64");
  return got.length === want.length && timingSafeEqual(got, want);
}
export function checkPasswordStrength(pw: string) {
  if (pw.length < 10) throw invalid("Use at least 10 characters.", { password: "Use at least 10 characters." });
  if (/^(.)\1+$/.test(pw) || /password|12345678|qwerty|aminhotel/i.test(pw)) throw invalid("That password is too easy to guess.", { password: "That password is too easy to guess." });
}

export interface SessionUser {
  id: string; email: string; name: string; kind: "guest" | "staff"; role: string | null; roleName: string | null; locale: "en" | "am" | "om";
  guestId: string | null; employeeId: string | null; mustChangePassword: boolean; permissions: string[];
}
export const can = (u: SessionUser | null, p: Permission) => !!u && u.kind === "staff" && u.permissions.includes(p);

export async function userFromToken(t: string | undefined): Promise<SessionUser | null> {
  if (!t) return null;
  const [u] = await sql`
    select u.id, u.email::text, u.full_name as name, u.kind, u.role_key as role, r.name as role_name, u.locale, u.must_change_password, g.id as guest_id, e.id as employee_id,
      coalesce((select array_agg(permission_key) from role_permissions where role_key = u.role_key), '{}') as permissions
    from sessions s join users u on u.id = s.user_id left join roles r on r.key = u.role_key
    left join guests g on g.user_id = u.id left join employees e on e.user_id = u.id
    where s.token_hash = ${sha256(t)} and s.expires_at > now() and u.is_active`;
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, kind: u.kind, role: u.role, roleName: u.role_name, locale: u.locale, guestId: u.guest_id, employeeId: u.employee_id, mustChangePassword: u.must_change_password, permissions: u.permissions };
}

/** For server components. */
export const currentUser = cache(async () => {
  const { cookies } = await import("next/headers");
  return userFromToken((await cookies()).get(SESSION_COOKIE)?.value);
});

export async function createSession(user: { id: string; kind: string }, ip: string, ua: string) {
  const t = token();
  const seconds = user.kind === "staff" ? STAFF_HOURS * 3600 : GUEST_DAYS * 86400;
  await sql`insert into sessions (token_hash, user_id, ip, user_agent, expires_at) values (${sha256(t)}, ${user.id}, ${ip}, ${ua.slice(0, 200)}, now() + ${seconds} * interval '1 second')`;
  await sql`update users set last_login_at = now(), failed_logins = 0, locked_until = null where id = ${user.id}`;
  return cookie(t, seconds);
}
export const cookie = (t: string, seconds: number) =>
  `${SESSION_COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES ? "; Secure" : ""}`;

let decoy: string | undefined;
export async function login(email: string, password: string) {
  const [u] = await sql`select id, kind, password_hash, is_active, locked_until > now() as locked from users where email = ${email}`;
  const bad = () => new AppError(401, "bad_login", "That email and password do not match.");
  if (!u) { await verifyPassword(password, (decoy ??= await hashPassword(token()))); throw bad(); } // same cost, so timing reveals nothing
  if (u.locked) throw new AppError(429, "locked", "Too many attempts. Please wait 15 minutes and try again.");
  if (!(await verifyPassword(password, u.password_hash)) || !u.is_active) {
    await sql`update users set failed_logins = failed_logins + 1, locked_until = case when failed_logins + 1 >= 8 then now() + interval '15 minutes' end where id = ${u.id}`;
    throw bad();
  }
  return { id: u.id as string, kind: u.kind as string };
}

/** Fixed-window limiter kept in Postgres so it also works across serverless instances. */
export async function rateLimit(key: string, limit: number, seconds: number) {
  const [r] = await sql`insert into rate_limits (key, window_start) values (${key}, to_timestamp(floor(extract(epoch from now()) / ${seconds}) * ${seconds}))
    on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`;
  if (r.count > limit) throw new AppError(429, "rate_limited", "Too many requests. Please wait a moment and try again.");
}
