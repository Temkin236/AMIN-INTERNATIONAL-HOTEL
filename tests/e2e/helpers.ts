import { expect, type Page } from "@playwright/test";
if (!process.env.DEMO_PASSWORD) try { process.loadEnvFile(".env.local"); } catch { /* set DEMO_PASSWORD instead */ }
export const PASSWORD = process.env.DEMO_PASSWORD ?? "";
export const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
/** Random dates far ahead, so repeated runs do not fill the same nights. */
export const farStay = () => { const a = 60 + Math.floor(Math.random() * 250); return { checkIn: day(a), checkOut: day(a + 2) }; };
let n = 0;
export const email = () => `guest.${Date.now().toString(36)}${n++}${Math.floor(Math.random() * 1e4)}@example.com`;
export async function book(page: Page, method: RegExp, mail = email()) {
  const s = farStay();
  await page.goto(`/book?checkIn=${s.checkIn}&checkOut=${s.checkOut}&adults=1`);
  await page.getByRole("button", { name: "Choose this room" }).first().click();
  await page.getByLabel("Full name").fill("Test Guest");
  await page.getByLabel("Email", { exact: false }).first().fill(mail);
  await page.getByLabel(/phone/i).first().fill("+251911000000");
  await page.getByRole("radio", { name: method }).check();
  await page.getByRole("checkbox", { name: /terms/i }).check();
  await page.getByRole("button", { name: "Reserve and continue" }).click();
  return { ...s, mail };
}
export async function staff(page: Page, who: string) {
  await page.goto("/admin");
  await page.getByLabel("Email").fill(`${who}@demo.example`); await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("navigation", { name: "Dashboard" })).toBeVisible(); await page.waitForLoadState("networkidle");
}
