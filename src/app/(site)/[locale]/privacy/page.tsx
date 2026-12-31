import type { Metadata } from "next";
import { loc, meta } from "@/lib/i18n/page";
import { getSettings } from "@/server/settings";
import { PageHead } from "@/components/site/bits";

type P = { params: Promise<{ locale: string }> };
export const revalidate = 60;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { l, t } = await loc(params); return meta(l, "/privacy", t.footer.privacy, t.hero.text); }
export default async function Page({ params }: P) {
  const { t } = await loc(params), s = await getSettings(), b = s.billing;
  const rows: [string, string][] = [["What we keep", "Your name, contact details, booking and payment references, and the identity document details that reception records at check-in. We never see or store card numbers."], ["Why", "To run your stay, meet legal duties and, only if you agree, send you offers."], ["Who can see it", "Hotel staff whose role needs it. Identity details are limited to reception and managers, and important actions are logged. Payment providers receive what they need to take a payment."], ["Cookies", "One cookie keeps you signed in. The website has no advertising or tracking cookies."], ["Your choices", "Ask reception to correct or delete your details. Some records must be kept for tax and safety reasons."]];
  return <><PageHead title={t.footer.privacy} /><div className="wrap py-16"><p className="measure mb-10 border-l-2 border-terra pl-4 leading-7 text-terra-dark">Draft wording. The hotel and its legal adviser must review this page before launch. The English text is the only version until then.</p><div lang="en">{b && rows.map(([h, x]) => <section key={h} className="measure mb-8"><h2 className="text-2xl">{h}</h2><p className="mt-2 leading-8">{x}</p></section>)}</div></div></>;
}
