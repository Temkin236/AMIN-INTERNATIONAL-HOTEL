import { expect, test } from "@playwright/test";
import { book, email } from "./helpers";

test("a guest books, pays on the test page and gets a confirmation", async ({ page }) => {
  await book(page, /test payment|sandbox/i);
  await expect(page.getByRole("heading", { name: "Test payment page" })).toBeVisible();
  await page.getByRole("button", { name: "Approve payment" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/confirmed/i);
  const doc = await page.getByRole("link", { name: /confirmation/i }).first().getAttribute("href");
  await page.goto(doc!); await expect(page.getByRole("heading", { name: "Booking confirmation" })).toBeVisible();
});
test("a declined payment does not confirm, and the guest can try again", async ({ page }) => {
  await book(page, /test payment|sandbox/i);
  await page.getByRole("button", { name: "Decline payment" }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/confirmed/i);
  await page.getByRole("button", { name: /test payment/i }).click();
  await page.getByRole("button", { name: "Approve payment" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/confirmed/i);
});
test("coming back without paying does not confirm", async ({ page }) => {
  await book(page, /test payment|sandbox/i);
  await page.getByRole("button", { name: /return to the booking/i }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/confirmed/i);
});
test("cash bookings wait for the hotel, and the guest can send a request", async ({ page }) => {
  await book(page, /cash|at the hotel/i);
  await expect(page.getByText(/AIH-/).first()).toBeVisible();
  await page.locator("textarea").last().fill("We would like a quiet room.");
  await page.getByRole("button", { name: /send/i }).last().click();
  await expect(page.getByText("We would like a quiet room.").first()).toBeVisible();
});
test("a booking link with a wrong key shows nothing", async ({ page }) => {
  await book(page, /cash|at the hotel/i); await page.waitForURL(/booking\/AIH/);
  const r = await page.goto(page.url().replace(/key=.{6}/, "key=AAAAAA")); expect(r!.status()).toBe(404);
});
test("a guest registers, sees a booking made with the account, and signs out", async ({ page }) => {
  const mail = email();
  await page.goto("/account/register");
  await page.getByLabel("Full name").fill("Selam Test"); await page.getByLabel("Email").first().fill(mail); await page.getByLabel(/phone/i).fill("+251911000001"); await page.getByLabel("Password").fill("a-long-guest-secret");
  await page.getByRole("button", { name: /create/i }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Selam");
  await book(page, /cash|at the hotel/i, mail); await page.waitForURL(/booking\/AIH/);
  const ref = (await page.getByText(/AIH-/).first().textContent())!.match(/AIH-\w+/)![0];
  await page.goto("/account"); await expect(page.getByText(ref).first()).toBeVisible();
  await page.getByRole("button", { name: /sign out/i }).click(); await page.waitForURL("**/");
  await page.goto("/account"); await expect(page.getByText(ref)).toHaveCount(0);
});
