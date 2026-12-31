import { en, type Dict } from "./en";
import { am } from "./am";
import { om } from "./om";
export type { Dict };
export const LOCALES = ["en", "am", "om"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", am: "አማርኛ", om: "Afaan Oromoo" };
export const dict = (l: string): Dict => (l === "am" ? am : l === "om" ? om : en);
export const isLocale = (l: string): l is Locale => (LOCALES as readonly string[]).includes(l);
export const href = (l: string, path: string) => (l === "en" ? path : `/${l}${path === "/" ? "" : path}`);
export const tr = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
/** Content from the database: the chosen language, then English. */
export const pickText = (v: Record<string, string> | null | undefined, l: string) => v?.[l] || v?.en || "";
