import { cache } from "react";
import { sql, type Json, type Tx } from "./db";

/** Everything the hotel can change without a developer. `confirmed: false` marks facts nobody has verified yet. */
export const defaults = {
  hotel: {
    name: "Amin International Hotel", tagline: "Where Southern Ethiopia Welcomes the World",
    // From public posts and the hotel's Google listing, December 2026. Sources: docs/RESEARCH.md.
    phone: "+251 97 455 0682", whatsapp: "", email: "", address: "Arkisha, Jinka, Ari Zone, South Ethiopia Regional State, Ethiopia",
    lat: 5.7762868, lng: 36.5690148, checkInTime: "14:00", checkOutTime: "12:00", tin: "", confirmed: false,
  },
  billing: { vatPercent: 15, servicePercent: 10, pricesIncludeTax: false, holdMinutes: 30, manualHoldHours: 24, depositPercent: 100, cancellationHours: 48, loyaltyPointsPer100: 1, confirmed: false },
  bank: { accounts: [] as { bank: string; name: string; number: string }[], cbeBirrShortCode: "" },
  about: { story: "", facilities: [] as { icon: string; title: string; text: string }[], confirmed: false },
  features: { restaurant: true, loyalty: true, corporate: true, events: true, experiences: true, airportPickup: true, usd: true, newsletter: true, aiInsights: true },
  demo: { enabled: false },
};
export type Settings = typeof defaults;
export type SettingKey = keyof Settings;

export async function loadSettings(t: Tx = sql): Promise<Settings> {
  const rows = await t<{ key: SettingKey; value: object }[]>`select key, value from hotel_settings`;
  const out = structuredClone(defaults) as Record<string, object>;
  for (const r of rows) if (r.key in out) out[r.key] = { ...out[r.key], ...r.value };
  return out as Settings;
}
export const getSettings = cache(() => loadSettings());

export async function saveSetting(key: SettingKey, value: object, userId: string | null) {
  await sql`insert into hotel_settings (key, value, updated_by) values (${key}, ${sql.json(value as Json)}, ${userId})
    on conflict (key) do update set value = hotel_settings.value || excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
}
export async function fxRate(currency: string, t: Tx = sql): Promise<string | null> {
  if (currency === "ETB") return "1";
  const [r] = await t`select etb_per_unit from fx_rates where currency = ${currency} order by effective_at desc, id desc limit 1`;
  return r?.etb_per_unit ?? null;
}
