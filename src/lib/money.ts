import Decimal from "decimal.js";
Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });
export type Num = string | number | Decimal;
export const D = (n: Num | null | undefined) => new Decimal(n ?? 0);
/** Every amount that is stored or shown passes through here: two decimals, half up, never a float. */
export const round2 = (n: Num) => D(n).toDecimalPlaces(2).toFixed(2);
export const sum = (xs: Num[]) => xs.reduce<Decimal>((a, b) => a.plus(b), D(0));

export interface Billing { vatPercent: number; servicePercent: number; pricesIncludeTax: boolean }
export interface Breakdown { subtotal: string; discount: string; service: string; tax: string; total: string }

/** Service charge applies to the discounted net; VAT applies to net + service charge. */
export function breakdown(gross: Num, discount: Num, b: Billing): Breakdown {
  const disc = Decimal.min(D(discount), D(gross));
  const after = D(gross).minus(disc);
  const svc = D(b.servicePercent).div(100), vat = D(b.vatPercent).div(100);
  if (b.pricesIncludeTax) {
    const total = D(round2(after));
    const net = total.div(svc.plus(1).times(vat.plus(1)));
    const service = D(round2(net.times(svc)));
    const tax = D(round2(net.plus(net.times(svc)).times(vat)));
    // Rounding residue is absorbed by the net line, so the parts always add up to the total.
    const netRounded = total.minus(service).minus(tax);
    const factor = after.isZero() ? D(1) : netRounded.div(after);
    const d = D(round2(disc.times(factor)));
    return { subtotal: round2(netRounded.plus(d)), discount: round2(d), service: round2(service), tax: round2(tax), total: round2(total) };
  }
  const net = D(round2(after));
  const service = D(round2(net.times(svc)));
  const tax = D(round2(net.plus(service).times(vat)));
  return { subtotal: round2(gross), discount: round2(disc), service: round2(service), tax: round2(tax), total: round2(net.plus(service).plus(tax)) };
}

export const fmtMoney = (n: Num, cur = "ETB", decimals?: number) => {
  const v = D(n), dp = decimals ?? (v.isInteger() ? 0 : 2);
  const [i, f] = v.abs().toFixed(dp).split(".");
  return `${v.lt(0) ? "−" : ""}${cur} ${i.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${f ? "." + f : ""}`;
};
export const compact = (n: Num) => { const v = D(n).toNumber(); return Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : Math.abs(v) >= 1e4 ? (v / 1e3).toFixed(0) + "K" : Math.round(v).toLocaleString("en-US"); };
