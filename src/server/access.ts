import { sql } from "./db";
import { findByLink } from "./booking";
import type { SessionUser } from "./auth";
/** A booking opens with its private link, or for the signed-in guest it belongs to. */
export async function openBooking(ref: string, key: string | undefined, user: SessionUser | null): Promise<string | null> {
  if (key) { const id = await findByLink(ref, key); if (id) return id; }
  if (user?.guestId) { const [r] = await sql`select id from reservations where ref = ${ref.toUpperCase()} and guest_id = ${user.guestId}`; if (r) return r.id; }
  return null;
}
