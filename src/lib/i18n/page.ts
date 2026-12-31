import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { dict, href, isLocale, LOCALES, type Locale } from "./index";
export async function loc(params: Promise<{ locale: string }>) { const { locale } = await params; if (!isLocale(locale)) notFound(); return { l: locale as Locale, t: dict(locale) }; }
export function meta(l: Locale, path: string, title: string, description: string, image = "/terrain/stills/og.webp"): Metadata {
  return { title, description: description.slice(0, 180), alternates: { canonical: href(l, path), languages: { ...Object.fromEntries(LOCALES.map((x) => [x, href(x, path)])), "x-default": href("en", path) } }, openGraph: { title, description: description.slice(0, 180), url: href(l, path), images: [{ url: image, width: 1200, height: 630 }], locale: { en: "en_GB", am: "am_ET", om: "om_ET" }[l], type: "website", siteName: "Amin International Hotel" }, twitter: { card: "summary_large_image" } };
}
