"use client";
import { usePathname } from "next/navigation";
import { dict } from "@/lib/i18n";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = dict(/^\/(am|om)(\/|$)/.exec(usePathname())?.[1] ?? "en");
  return <div className="grid min-h-svh place-items-center bg-forest-950 px-6 text-center text-ivory"><div><h1 className="text-4xl">{t.common.error}</h1><button onClick={reset} className="btn btn-gold mt-8">{t.book.retry}</button></div></div>;
}
