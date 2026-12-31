import type { MetadataRoute } from "next";
import { href, LOCALES } from "@/lib/i18n";
import { destinations, publicRooms } from "@/server/public";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000", [d, r] = await Promise.all([destinations(), publicRooms()]);
  const paths = ["/", "/about", "/rooms", "/restaurant", "/facilities", "/discover", "/gallery", "/offers", "/contact", ...d.map((x) => `/discover/${x.slug}`), ...r.filter((x) => !x.is_sample).map((x) => `/rooms/${x.slug}`)];
  return paths.flatMap((p) => LOCALES.map((l) => ({ url: base + href(l, p), alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, base + href(x, p)])) } })));
}
