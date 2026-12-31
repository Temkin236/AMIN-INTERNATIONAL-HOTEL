import "./env";
import { sql } from "../src/server/db";
import { checkPasswordStrength, hashPassword, token } from "../src/server/auth";
/** npm run admin:create -- email "Full Name" [role]. Prints a one-time password unless ADMIN_PASSWORD is set. */
const [email, name = "Administrator", role = "super_admin"] = process.argv.slice(2);
if (!email?.includes("@")) { console.error('Usage: npm run admin:create -- email "Full Name" [role]'); process.exit(1); }
const given = process.env.ADMIN_PASSWORD, pw = given ?? token(12);
checkPasswordStrength(pw);
await sql`insert into users (email, full_name, password_hash, kind, role_key, must_change_password) values (${email}, ${name}, ${await hashPassword(pw)}, 'staff', ${role}, ${!given})
  on conflict (email) do update set password_hash = excluded.password_hash, role_key = excluded.role_key, kind = 'staff', is_active = true, must_change_password = excluded.must_change_password, failed_logins = 0, locked_until = null`;
console.log(`${email} can sign in at /admin as ${role}.${given ? "" : ` One-time password: ${pw}`}`);
await sql.end();
