import { read } from "@/server/storage";
import { sql } from "@/server/db";
import { currentUser } from "@/server/auth";
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params, f = await read(name);
  if (!f) return new Response("Not found", { status: 404 });
  const [m] = await sql`select origin from media_assets where path = ${"/media/" + name}`;
  const priv = !m || m.origin === "private";
  if (priv && (await currentUser())?.kind !== "staff") return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "content-type": f.mime, "cache-control": priv ? "private, no-store" : "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
}
