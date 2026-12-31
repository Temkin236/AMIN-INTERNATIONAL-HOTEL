import { loc } from "@/lib/i18n/page";
import { PageHead } from "@/components/site/bits";
import { Reset } from "@/components/site/account";
export const metadata = { title: "Account", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string }> }) { const { l, t } = await loc(params); return <><PageHead title={t.account.reset}  /><div className="wrap py-16"><div className="max-w-md"><Reset l={l} t={t} token={(await searchParams).token ?? ""} /></div></div></>; }
