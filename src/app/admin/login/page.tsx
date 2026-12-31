import { redirect } from "next/navigation";
import Image from "next/image";
import { currentUser } from "@/server/auth";
import { getSettings } from "@/server/settings";
import { Login } from "../gates";
export const metadata = { title: "Staff sign in" };
export default async function Page() {
  const u = await currentUser(); if (u?.kind === "staff") redirect("/admin");
  const s = await getSettings();
  return <main className="grid min-h-svh lg:grid-cols-[1.2fr_1fr]"><div className="relative hidden bg-forest-950 lg:block"><Image src="/terrain/stills/region.webp" alt="" fill priority className="object-cover opacity-70" sizes="60vw" /><Image src="/brand/logo-ivory.svg" alt="Amin International Hotel" width={300} height={64} unoptimized className="relative m-12 h-14 w-auto" /></div>
    <div className="grid place-items-center p-6"><div className="w-full max-w-sm"><h1 className="text-4xl text-forest-900">Staff sign in</h1><p className="mb-8 mt-2 text-ink-soft">For the hotel team.</p><Login />{s.demo.enabled && <p className="mt-8 border-l-2 border-gold pl-4 text-sm leading-6">This is a demonstration with sample data. Sign-in details are in the setup guide.</p>}<a href="/" className="link mt-8 inline-block text-sm">Back to the website</a></div></div></main>;
}
