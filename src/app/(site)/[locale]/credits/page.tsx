import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { href } from "@/lib/i18n";
import * as Q from "@/server/public";
import { PageHead } from "@/components/site/bits";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/credits", t.footer.credits, t.gallery.regionNote); }
export default async function Page({ params }: P) {
  const { l, t } = await loc(params), pics = (await Q.media()).filter((m) => m.origin === "regional");
  return <><PageHead title={t.footer.credits} intro={t.gallery.regionNote} /><div className="wrap py-16"><ul>{pics.map((m) => <li key={m.id} className="border-b border-sand-300 py-5 leading-7"><strong className="font-medium">{m.title}</strong><br />{m.author}, <a className="link" href={m.license_url ?? "#"} rel="license noopener" target="_blank">{m.license}</a>, <a className="link" href={m.source_url ?? "#"} rel="noopener" target="_blank">Wikimedia Commons</a>. Resized, otherwise unchanged.</li>)}
    <li className="border-b border-sand-300 py-5 leading-7"><strong className="font-medium">3D landscapes and contour patterns</strong><br />Made for this website from <a className="link" href="https://registry.opendata.aws/terrain-tiles/" rel="noopener" target="_blank">Terrain Tiles on AWS</a> (SRTM and other public elevation data) and river lines from <a className="link" href="https://www.naturalearthdata.com/" rel="noopener" target="_blank">Natural Earth</a>. Heights are exaggerated about four and a half times. These are drawings, not photographs.</li>
    <li className="border-b border-sand-300 py-5 leading-7"><strong className="font-medium">The hotel front and the rooms</strong><br />3D models made for this website. The hotel front follows published facts about the building; it is not to scale and its sides are imagined. The rooms and the views from their windows are imagined and do not show the hotel's own.</li></ul></div></>;
}
