export const HOTEL_TZ = "Africa/Addis_Ababa";
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: HOTEL_TZ }).format(new Date());
export const addDays = (d: string, n: number) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
export const eachNight = (a: string, b: string) => Array.from({ length: Math.max(0, nightsBetween(a, b)) }, (_, i) => addDays(a, i));
const tags = { en: "en-GB", am: "am-ET", om: "om-ET" } as const;
export type Loc = keyof typeof tags;
// Browsers and Node disagree on Afaan Oromo dates, so its names are kept here.
const omMonths = ["Amajjii", "Guraandhala", "Bitooteessa", "Ebla", "Caamsaa", "Waxabajjii", "Adoolessa", "Hagayya", "Fulbaana", "Onkololeessa", "Sadaasa", "Muddee"], omDays = ["Dilbata", "Wiixata", "Kibxata", "Roobii", "Kamisa", "Jimaata", "Sanbata"];
const enMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], enDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const fmtDate = (d: string | Date, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }, l: Loc = "en") => {
  // The Gregorian calendar is forced so staff and guests always compare like with like.
  const plain = typeof d === "string" && d.length === 10, at = plain ? new Date(d + "T00:00:00Z") : new Date(d), opt = { ...o, timeZone: plain ? "UTC" : HOTEL_TZ };
  if (l !== "om") return new Intl.DateTimeFormat(tags[l] + "-u-ca-gregory", opt).format(at);
  return new Intl.DateTimeFormat("en-GB-u-ca-gregory", opt).formatToParts(at).map((p) => {
    const long = (xs: string[], en: string[]) => { const n = xs[en.indexOf(p.value.slice(0, 3))]; return n ? (p.value.length > 4 ? n : n.slice(0, 3)) : p.value; };
    return p.type === "month" ? long(omMonths, enMonths) : p.type === "weekday" ? long(omDays, enDays) : p.value;
  }).join("");
};
export const fmtTime = (d: string | Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: HOTEL_TZ }).format(new Date(d));
export const fmtDateTime = (d: string | Date) => `${fmtDate(new Date(d), { day: "numeric", month: "short" })}, ${fmtTime(d)}`;
