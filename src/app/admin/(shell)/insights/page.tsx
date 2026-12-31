import Link from "next/link";
import { CircleAlert, CircleCheck, Eye } from "lucide-react";
import { gate } from "@/server/gate";
import { insights, summaryReady } from "@/server/insights";
import { Page, Panel } from "@/components/admin/ui";
import { Summary } from "./summary";
export const metadata = { title: "Insights" };
export default async function Insights() {
  await gate("finance.view"); const { list } = await insights();
  const look = { good: [CircleCheck, "text-[#0f7a55]", "Going well"], watch: [Eye, "text-gold-dark", "Keep an eye on it"], act: [CircleAlert, "text-terra", "Worth acting on"] } as const, order = { act: 0, watch: 1, good: 2 };
  return <Page title="Insights" intro="Worked out from the hotel's own records with fixed rules. Every figure comes from the database, and nothing here can change a booking."><Panel title="Summary in words">{summaryReady() ? <Summary /> : <p className="leading-7">An optional summary written by Claude appears here once an Anthropic API key is added. It may only quote figures the system has already checked.</p>}</Panel>
    <ul className="divide-y divide-(--color-line) border border-(--color-line) bg-white">{[...list].sort((a, b) => order[a.tone] - order[b.tone]).map((i) => { const [I, c, l] = look[i.tone]; return <li key={i.title} className="flex gap-5 px-6 py-5"><I size={24} className={`mt-1 shrink-0 ${c}`} aria-label={l} /><div><h2 className="text-xl">{i.title}</h2><p className="mt-1 max-w-3xl leading-7">{i.text}</p>{i.link && <Link className="link mt-1 inline-block" href={i.link}>Open</Link>}</div></li>; })}</ul></Page>;
}
