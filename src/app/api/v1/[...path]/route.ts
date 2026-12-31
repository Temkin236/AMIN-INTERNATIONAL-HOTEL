import { after } from "next/server";
import "@/server/api";
import { dispatch } from "@/server/endpoint";
import { expireHolds } from "@/server/booking";
import { flushOutbox } from "@/server/notify";
import { reportError } from "@/server/audit";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
let swept = 0;
const h = async (req: Request, { params }: { params: Promise<{ path: string[] }> }) => {
  const path = (await params).path;
  // Rooms held for payments that never came go back on sale before the next guest looks, even if the scheduler is slow.
  if ((path[0] === "availability" || path[0] === "bookings") && Date.now() - swept > 30_000) { swept = Date.now(); await expireHolds().catch((e) => reportError("sweep holds", e)); }
  const res = await dispatch(req, path);
  // Messages go out straight after the answer; the scheduled job only retries what failed.
  if (req.method !== "GET" && res.ok) after(() => flushOutbox(20).then(() => {}, (e) => reportError("outbox", e)));
  return res;
};
export { h as GET, h as POST, h as PATCH, h as DELETE };
