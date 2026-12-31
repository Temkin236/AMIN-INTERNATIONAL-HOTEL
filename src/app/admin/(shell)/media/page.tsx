import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { Page } from "@/components/admin/ui";
import { Act, Modal } from "@/components/admin/act";
import { Upload } from "./upload";
export const metadata = { title: "Photo library" };
const from: Record<string, string> = { hotel: "Hotel's own", regional: "Licensed photograph", illustration: "Illustration" };
export default async function Media() {
  await gate("marketing.manage", "content.manage"); const xs = await sql`select * from media_assets where origin <> 'private' order by created_at desc limit 300`;
  return <Page title="Photo library" intro="Pictures marked as the hotel's own appear in the gallery. Work by others keeps its author, source and licence, and is credited on the website." actions={<Modal label="Upload" title="Upload a file" className="btn btn-gold btn-sm"><Upload /></Modal>}>
    {xs.length ? <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{xs.map((m) => <li key={m.id} className="flex flex-col border border-(--color-line) bg-white">{m.kind === "image" ? <img src={m.path} alt={m.alt?.en || m.title} loading="lazy" className="aspect-[4/3] w-full object-cover" /> : <a href={m.path} className="grid aspect-[4/3] place-items-center bg-sand-200">{m.kind === "video" ? "Video" : "Document"}</a>}<div className="flex flex-1 flex-col p-4"><p className="font-medium leading-5">{m.title}</p><p className="mt-1 text-sm text-ink-soft">{from[m.origin]}{m.author && `, ${m.author}`}</p>{m.license && <p className="text-sm">{m.source_url ? <a className="link" href={m.source_url} target="_blank" rel="noopener">{m.license}</a> : m.license}</p>}<div className="mt-auto pt-3"><Act to={`/media/${m.id}`} method="DELETE" ok="Removed" sure="It disappears from every page that uses it." className="link text-sm">Remove</Act></div></div></li>)}</ul> : <p className="border border-(--color-line) bg-white p-12 text-center text-ink-soft">No pictures yet. Upload the hotel's own photographs first.</p>}</Page>;
}
