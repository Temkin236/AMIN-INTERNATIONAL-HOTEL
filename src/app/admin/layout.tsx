import "@/app/globals.css";
import { Toaster } from "@/components/admin/act";
export const metadata = { title: { default: "Dashboard", template: "%s | Amin International Hotel" }, robots: { index: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body className="adm">{children}<Toaster /></body></html>; }
