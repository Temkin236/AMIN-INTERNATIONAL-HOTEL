import { timingSafeEqual } from "node:crypto";
import { runJobs } from "@/server/jobs";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
export async function GET(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runJobs());
}
