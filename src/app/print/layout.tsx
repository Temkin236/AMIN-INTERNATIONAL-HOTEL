import "@/app/globals.css";
export const metadata = { title: "Document", robots: { index: false }, referrer: "no-referrer" as const };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body className="!bg-sand-200 print:!bg-white">{children}</body></html>; }
