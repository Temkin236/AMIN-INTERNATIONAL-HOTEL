import "@/app/globals.css";
import type { Metadata, Viewport } from "next";
import { loc } from "@/lib/i18n/page";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { Reveal } from "@/components/site/reveal";
import { getSettings } from "@/server/settings";

// Pages are made on first visit and refreshed at most once a minute, so a build never needs the database.
export const revalidate = 60;
export const generateStaticParams = () => [];
export const viewport: Viewport = { themeColor: "#0a211a" };
export const metadata: Metadata = { metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"), title: { default: "Amin International Hotel, Jinka", template: "%s | Amin International Hotel, Jinka" } };
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { l, t } = await loc(params), s = await getSettings();
  return <html lang={l} className="no-js" suppressHydrationWarning><body>
    <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.remove('no-js')" }} />
    <a href="#main" className="btn btn-gold fixed left-4 top-3 z-50 -translate-y-24 focus:translate-y-0">{t.nav.skip}</a>
    <Header l={l} t={t} />
    <main id="main" tabIndex={-1} className="outline-none">{children}</main>
    <Footer l={l} t={t} />
    {s.demo.enabled && <p className="no-print sticky bottom-0 z-30 bg-terra-dark px-4 py-2 text-center text-sm text-white">{t.common.demo}</p>}
    <Reveal />
  </body></html>;
}
