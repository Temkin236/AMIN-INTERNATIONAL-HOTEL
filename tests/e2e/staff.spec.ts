import { expect, test, type Page } from "@playwright/test";
import { day, email, staff } from "./helpers";
const CLOSED = /Nothing to show here/;
const modal = (p: Page) => p.getByRole("dialog");

test("reception: walk-in, check-in, a charge, payment, check-out, invoice, then housekeeping cleans the room", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await staff(page, "receptionist"); await page.goto(`/admin/reservations/new`);
  await page.getByLabel("Check-in").fill(day(0)); await page.getByLabel("Check-out").fill(day(1));
  await page.locator("fieldset").filter({ hasText: "Category" }).locator("label:not(:has(input:disabled))").first().click();
  await page.getByLabel("Full name").fill("Walk In Test"); await page.getByLabel(/phone/i).first().fill("+251911222333");
  await page.getByRole("button", { name: "Save reservation" }).click(); await page.waitForURL(/reservations\/[0-9a-f-]{36}/); const url = page.url();
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await modal(page).getByLabel("I have seen the original document").check(); const force = modal(page).getByLabel(/even if housekeeping/); if (await force.count()) await force.check();
  await modal(page).getByRole("button", { name: "Check in" }).click(); await expect(page.getByRole("button", { name: "Check out", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add charge", exact: true }).click(); await modal(page).getByLabel("Description").fill("Laundry"); await modal(page).getByLabel(/^Amount/).fill("100"); await modal(page).getByRole("button", { name: "Add charge" }).click(); await expect(page.getByText("Laundry").first()).toBeVisible();
  await page.getByRole("button", { name: "Check out", exact: true }).click(); await modal(page).getByRole("button", { name: "Check out" }).click(); await expect(page.getByText(/still due/).first()).toBeVisible(); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Take payment", exact: true }).first().click(); await modal(page).getByRole("button", { name: "Record payment" }).click(); await expect(modal(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Check out", exact: true }).click(); await modal(page).getByRole("button", { name: "Check out" }).click(); await expect(page.getByText("Checked out").first()).toBeVisible();
  const inv = page.locator('a[href*="/print/invoice"]').first(); await expect(inv).toBeVisible(); await page.goto((await inv.getAttribute("href"))!); await expect(page.getByText("Walk In Test").first()).toBeVisible(); await expect(page.getByText("Laundry").first()).toBeVisible();
  const hk = await (await browser.newContext()).newPage(); await staff(hk, "housekeeping.manager"); await hk.goto("/admin/housekeeping"); await expect(hk.getByText(/check-?out clean/i).first()).toBeVisible(); await hk.goto(url); await expect(hk.getByText(CLOSED)).toBeVisible(); await expect(hk.getByText("Walk In Test")).toHaveCount(0);
});
test("restaurant: an order goes from the till to the kitchen and gets paid", async ({ page }) => {
  await staff(page, "restaurant.manager"); await page.goto("/admin/restaurant");
  await page.getByRole("radio", { name: "Takeaway" }).click(); await page.getByRole("button", { name: /ETB/ }).filter({ hasText: "Ful" }).click();
  await page.getByRole("button", { name: /send/i }).click(); const open = page.getByRole("button", { name: /Takeaway.*#\d+/ }).last(); await expect(open).toBeVisible(); const n = (await open.textContent())!.match(/#\d+/)![0];
  await page.goto("/admin/kitchen"); await expect(page.getByText(new RegExp(`${n}\\b`)).first()).toBeVisible();
  await page.goto("/admin/restaurant"); await page.getByRole("button", { name: new RegExp(`Takeaway.*${n}\\b`) }).click(); await page.getByRole("button", { name: /take payment|^pay/i }).first().click(); if (await modal(page).count()) await modal(page).getByRole("button").last().click();
  await expect(page.getByRole("button", { name: new RegExp(`Takeaway.*${n}\\b`) })).toHaveCount(0);
});
test("each role sees its own menu and cannot open the rest", async ({ browser }) => {
  test.setTimeout(90_000);
  for (const [who, yes, no] of [["housekeeping.staff", ["/admin/housekeeping"], ["/admin/finance", "/admin/reservations", "/admin/users", "/admin/insights"]], ["accountant", ["/admin/finance", "/admin/payments"], ["/admin/users", "/admin/restaurant", "/admin/settings"]], ["restaurant.staff", ["/admin/restaurant", "/admin/kitchen"], ["/admin/payments", "/admin/guests", "/admin/inventory"]], ["owner", ["/admin", "/admin/finance", "/admin/audit"], ["/admin/users"]]] as const) {
    const c = await browser.newContext(), p = await c.newPage(); await staff(p, who); const nav = p.getByRole("navigation", { name: "Dashboard" });
    for (const u of yes) { expect((await p.goto(u))!.status(), `${who} ${u}`).toBe(200); await expect(nav.locator(`a[href="${u}"]`)).toHaveCount(1); }
    for (const u of no) { await p.goto(u); await expect(p.getByText(CLOSED), `${who} ${u}`).toBeVisible(); await expect(nav.locator(`a[href="${u}"]`)).toHaveCount(0); } await c.close();
  }
});
test("a price change in the dashboard shows on the website at once", async ({ page }) => {
  await staff(page, "general.manager"); const price = String(3000 + Math.floor(Math.random() * 900)); await page.goto("/admin/manage/room-types");
  const row = page.getByRole("row", { name: /Standard room/ }); await row.getByRole("button", { name: "Edit" }).click(); await modal(page).getByLabel(/Standard price/).fill(price); await modal(page).getByRole("button", { name: /save/i }).click(); await expect(modal(page)).toHaveCount(0);
  await page.goto("/rooms"); await expect(page.getByText(`${price[0]},${price.slice(1)}`).first()).toBeVisible();
});
test("a guest's message reaches the dashboard", async ({ page }) => {
  const mail = email(); await page.goto("/contact"); await page.getByLabel(/name/i).first().fill("Curious Guest"); await page.getByLabel(/email/i).first().fill(mail); await page.locator("main textarea").first().fill("Do you have a quiet room for a week?"); await page.locator("main").getByRole("button", { name: /send/i }).first().click(); await expect(page.locator("main").getByRole("status").or(page.getByText(/thank you/i)).first()).toBeVisible();
  await staff(page, "receptionist"); await page.goto("/admin/manage/inquiries"); await expect(page.getByText("Curious Guest").first()).toBeVisible();
});
