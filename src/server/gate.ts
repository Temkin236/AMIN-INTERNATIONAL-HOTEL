import { notFound, redirect } from "next/navigation";
import { can, currentUser, type SessionUser } from "./auth";
import type { Permission } from "@/lib/permissions";
/** Every staff page calls this first. The menu only hides links; this is what keeps people out. */
export async function gate(...any: Permission[]): Promise<SessionUser & { can: (p: Permission) => boolean }> {
  const u = await currentUser();
  if (!u || u.kind !== "staff") redirect("/admin/login");
  if (u.mustChangePassword) redirect("/admin/password");
  if (any.length && !any.some((p) => can(u, p))) notFound();
  return Object.assign(u, { can: (p: Permission) => can(u, p) });
}
