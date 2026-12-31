"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { dict, href } from "@/lib/i18n";
export default function NotFound() {
  const l = /^\/(am|om)(\/|$)/.exec(usePathname())?.[1] ?? "en", t = dict(l);
  return <div className="grid min-h-svh place-items-center bg-forest-950 bg-cover bg-center px-6 text-center text-ivory" style={{ backgroundImage: "url(/terrain/contours.svg)" }}><div><h1 className="text-5xl">{t.common.notFound}</h1><p className="mt-4 text-lg">{t.common.notFoundText}</p><Link href={href(l, "/")} className="btn btn-gold mt-8">{t.common.goHome}</Link></div></div>;
}
