import { describe, expect, it } from "vitest";
import { addDays, eachNight, isDate, nightsBetween, fmtDate } from "@/lib/dates";
import { PERMISSIONS, ROLES } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";
import { safeFill } from "@/server/insights";
import { sniff } from "@/server/storage";
import { emailHtml } from "@/server/notify";
import { en } from "@/lib/i18n/en"; import { am } from "@/lib/i18n/am"; import { om } from "@/lib/i18n/om";

describe("dates", () => {
  it("counts nights across month, year and leap day", () => { expect(nightsBetween("2027-02-28", "2027-03-01")).toBe(1); expect(nightsBetween("2028-02-28", "2028-03-01")).toBe(2); expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); expect(eachNight("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]); });
  it("refuses impossible dates", () => { for (const d of ["2027-02-30", "2027-13-01", "tomorrow", "2027-1-1", ""]) expect(isDate(d)).toBe(false); });
  it("prints in three languages", () => { for (const l of ["en", "am", "om"] as const) expect(fmtDate("2027-01-07", undefined, l)).toMatch(/7/); });
});
describe("roles", () => {
  const has = (r: string, p: string) => (ROLES.find((x) => x.key === r)!.permissions as string[]).includes(p);
  it("has the ten roles in the brief", () => expect(ROLES).toHaveLength(10));
  it("keeps money away from those who do not need it", () => { for (const r of ["receptionist", "housekeeping_manager", "housekeeping_staff", "restaurant_manager", "restaurant_staff", "inventory_manager"]) for (const p of ["finance.view", "finance.manage", "payments.manage"]) expect(has(r, p), `${r} ${p}`).toBe(false); });
  it("keeps identity documents with the front desk and management", () => expect(ROLES.filter((r) => (r.permissions as string[]).includes("guests.sensitive")).map((r) => r.key)).toEqual(["super_admin", "owner", "general_manager", "receptionist"]));
  it("only the super administrator manages logins", () => expect(ROLES.filter((r) => (r.permissions as string[]).includes("users.manage")).map((r) => r.key)).toEqual(["super_admin"]));
  it("uses only known permissions in managed lists", () => { for (const r of RESOURCES) for (const p of [...r.view, r.edit]) expect(p in PERMISSIONS).toBe(true); });
});
describe("written summary guard", () => {
  const t = { occupancy: "61%", owed: "ETB 5,000" };
  it("fills in verified figures", () => expect(safeFill("Occupancy is {{occupancy}}.", t)).toBe("Occupancy is 61%."));
  it("throws away invented figures", () => { for (const s of ["Occupancy is 70%.", "Revenue doubled to {{owed}} from 3", "About half the rooms", "Up ten points", "It is {{profit}}"]) expect(safeFill(s, t)).toBeNull(); });
});
describe("uploads", () => {
  it("trusts bytes, not names", () => { expect(sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))?.mime).toBe("image/png"); expect(sniff(Buffer.from("<svg onload=alert(1)>........"))).toBeNull(); expect(sniff(Buffer.from("<html><script>1</script></html>"))).toBeNull(); });
});
describe("email", () => { it("escapes guest text", () => { const h = emailHtml("Hi <b>", "Dear <script>alert(1)</script>", { name: "H", address: "", phone: "" }); expect(h).not.toContain("<script>"); }); });
describe("translations", () => {
  const keys = (o: any, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, p + k + ".") : [p + k]));
  it("cover every English string", () => { const e = keys(en).sort(); expect(keys(am).sort()).toEqual(e); expect(keys(om).sort()).toEqual(e); });
  it("keep the same {blanks}", () => { const at = (o: any, k: string) => k.split(".").reduce((x, y) => x[y], o); const v = (s: any) => typeof s === "string" ? [...s.matchAll(/\{\w+\}/g)].map(String).sort().join() : ""; for (const k of keys(en)) for (const l of [am, om]) expect(v(at(l, k)), k).toBe(v(at(en, k))); });
});
