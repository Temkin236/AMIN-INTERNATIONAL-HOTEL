import { notFound } from "next/navigation";
import { gate } from "@/server/gate";
import * as C from "@/server/crud";
import { resource } from "@/lib/resources";
import { Page, Tabs } from "@/components/admin/ui";
import { siblings } from "../tabs";
import { Manage } from "./manage";
export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }) { return { title: resource((await params).resource)?.title ?? "List" }; }
export default async function ManagePage({ params }: { params: Promise<{ resource: string }> }) {
  const { resource: key } = await params, r = resource(key); if (!r) notFound();
  const u = await gate(...r.view, r.edit), [rows, options] = await Promise.all([C.list(r, u), C.refOptions(r)]), keep = new Set(["id", ...r.fields.map((f) => f.key)]);
  return <Page title={r.title} intro={r.intro}><Tabs items={r.key === "lost-and-found" ? [["/admin/housekeeping", "Board"], ["/admin/manage/lost-and-found", "Lost and found"]] : siblings(r.group, u.can)} on={`/admin/manage/${r.key}`} />
    <Manage r={r} rows={rows.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => keep.has(k)).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])))} options={options} edit={u.can(r.edit)} /></Page>;
}
