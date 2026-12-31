import { describe, expect, it } from "vitest";
import { breakdown, D, fmtMoney, round2, sum } from "@/lib/money";
const b = (vat = 15, svc = 10, inc = false) => ({ vatPercent: vat, servicePercent: svc, pricesIncludeTax: inc });
describe("money", () => {
  it("does not inherit binary float errors", () => { expect(sum(["0.1", "0.2"]).toString()).toBe("0.3"); expect(round2("1.005")).toBe("1.01"); expect(round2("2.675")).toBe("2.68"); });
  it("puts VAT on net plus service", () => expect(breakdown("1000", "0", b())).toEqual({ subtotal: "1000.00", discount: "0.00", service: "100.00", tax: "165.00", total: "1265.00" }));
  it("takes the discount off first", () => expect(breakdown("1000", "100", b())).toEqual({ subtotal: "1000.00", discount: "100.00", service: "90.00", tax: "148.50", total: "1138.50" }));
  it("never discounts below zero", () => expect(breakdown("100", "500", b()).total).toBe("0.00"));
  it("keeps a tax-inclusive price at exactly that price", () => expect(breakdown("1265", "0", b(15, 10, true))).toEqual({ subtotal: "1000.00", discount: "0.00", service: "100.00", tax: "165.00", total: "1265.00" }));
  it("always adds up, over 20,000 awkward amounts", () => {
    let seed = 7; const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 20000; i++) {
      const g = round2(r() * 90000), x = breakdown(g, round2(r() * 0.4 * +g), b(Math.floor(r() * 20), Math.floor(r() * 15), r() > 0.5));
      if (!D(x.subtotal).minus(x.discount).plus(x.service).plus(x.tax).eq(x.total)) throw new Error(JSON.stringify({ g, x }));
    }
  });
  it("prints amounts", () => { expect(fmtMoney("1234567.5")).toBe("ETB 1,234,567.50"); expect(fmtMoney("-12")).toBe("−ETB 12"); expect(fmtMoney(D("0").neg())).toBe("ETB 0"); });
});
