import { loc } from "@/lib/i18n/page";
import { PageHead } from "@/components/site/bits";
import { Forgot } from "@/components/site/account";
export const metadata = { title: "Account", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page({ params }: { params: Promise<{ locale: string }> }) { const { l, t } = await loc(params); return <><PageHead title={t.account.forgot} intro={t.account.forgotText} /><div className="wrap py-16"><div className="max-w-md"><Forgot l={l} t={t} /></div></div></>; }
