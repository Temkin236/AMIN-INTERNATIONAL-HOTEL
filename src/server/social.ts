import { sql, type Json } from "./db";
import { notifyStaff } from "./notify";
import { reportError } from "./audit";

/**
 * Facebook Pages and Instagram professional accounts can be published to through Meta's Graph API.
 * TikTok only allows direct posting for apps it has audited, and YouTube needs a video plus a verified project,
 * so those are prepared here and handed to a person when their time comes.
 */
const G = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? "v23.0"}`;
export const platformStatus = () => ({
  facebook: { auto: !!process.env.META_PAGE_TOKEN && !!process.env.META_PAGE_ID, note: "Publishes itself once the hotel's Page is connected." },
  instagram: { auto: !!process.env.META_PAGE_TOKEN && !!process.env.INSTAGRAM_USER_ID, note: "Publishes itself for a professional account linked to the Page. Needs an image." },
  tiktok: { auto: false, note: "Posted by hand. TikTok requires an audited app for direct publishing." },
  youtube: { auto: false, note: "Posted by hand. Uploads need a verified Google project." },
});
async function graph(path: string, body: Record<string, string>) {
  const r = await fetch(G() + path, { method: "POST", body: new URLSearchParams({ ...body, access_token: process.env.META_PAGE_TOKEN! }), signal: AbortSignal.timeout(30_000) });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message ?? `Meta refused the post (${r.status})`);
  return d;
}
export async function publishDue() {
  const due = await sql`update marketing_posts set status = 'needs_manual' where id in (select id from marketing_posts where status = 'scheduled' and scheduled_at <= now() for update skip locked) returning *`;
  for (const p of due) {
    const st = platformStatus(), results: Record<string, unknown> = {}, manual: string[] = [];
    const [m] = p.media_id ? await sql`select path, kind from media_assets where id = ${p.media_id}` : [];
    const img = m?.kind === "image" ? (process.env.APP_URL ?? "") + m.path : null;
    for (const pl of p.platforms as (keyof typeof st)[]) {
      if (!st[pl]?.auto || (pl === "instagram" && !img)) { manual.push(pl); results[pl] = { state: "by_hand" }; continue; }
      try {
        if (pl === "facebook") results.facebook = { state: "published", id: (await graph(`/${process.env.META_PAGE_ID}/${img ? "photos" : "feed"}`, img ? { url: img, caption: p.caption } : { message: p.caption })).id };
        else { const c = await graph(`/${process.env.INSTAGRAM_USER_ID}/media`, { image_url: img!, caption: p.caption }); results.instagram = { state: "published", id: (await graph(`/${process.env.INSTAGRAM_USER_ID}/media_publish`, { creation_id: c.id })).id }; }
      } catch (e) { results[pl] = { state: "failed", error: (e as Error).message }; await reportError("social", e); }
    }
    const failed = Object.values(results).some((r: any) => r.state === "failed");
    await sql`update marketing_posts set status = ${failed ? "failed" : manual.length ? "needs_manual" : "published"}, results = ${sql.json(results as Json)} where id = ${p.id}`;
    if (manual.length) await notifyStaff("marketing.manage", "marketing", `Time to post: ${p.title}`, `Post by hand on ${manual.join(", ")}. The caption and image are ready.`, "/admin/marketing");
  }
  return due.length;
}
