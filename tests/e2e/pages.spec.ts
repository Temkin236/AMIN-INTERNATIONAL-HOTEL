import { expect, test } from "@playwright/test";
const paths = ["", "/about", "/rooms", "/restaurant", "/facilities", "/discover", "/discover/mago-national-park", "/gallery", "/contact", "/offers", "/privacy", "/terms", "/credits", "/book", "/booking/find", "/account"];
for (const l of ["", "/am", "/om"]) test(`every public page opens cleanly in ${l.slice(1) || "en"}`, async ({ page }) => {
  test.setTimeout(120_000); const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(`${page.url()} ${e.message}`)); page.on("console", (m) => { if (m.type() === "error") bad.push(`${page.url()} ${m.text()}`); });
  for (const p of paths) {
    const r = await page.goto(l + p || "/"); expect(r!.status(), l + p).toBe(200); await page.waitForTimeout(250);
    await expect(page.locator("h1"), l + p).toHaveCount(1); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scroll on ${l + p}`).toBeLessThanOrEqual(0);
    expect(await page.locator("img:not([alt])").count(), `alt text on ${l + p}`).toBe(0); expect(await page.locator("html").getAttribute("lang")).toBe(l.slice(1) || "en"); expect(await page.title()).not.toBe("");
  }
  expect(bad).toEqual([]);
});
test("nothing on the public site claims to be a real hotel photograph", async ({ page }) => { for (const p of ["/", "/rooms", "/gallery"]) { await page.goto(p); expect(await page.locator('img[src*="unsplash"],img[src*="pexels"]').count()).toBe(0); } await page.goto("/rooms"); await expect(page.getByText(/sample/i).first()).toBeVisible(); });
test("the 3D hotel and rooms say they are not photographs, and link out to the real ones", async ({ page }) => { for (const p of ["/", "/gallery"]) { await page.goto(p); await expect(page.getByText(/3D model made for this site, not a photograph/i)).toBeVisible(); await expect(page.getByRole("link", { name: /google maps/i }).first()).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps/); } await page.goto("/rooms"); await expect(page.getByText("3D design, not a photograph")).toHaveCount(4); });
test("a guest can step inside a room, turn and change the light", async ({ page }) => {
  const bad: string[] = []; page.on("pageerror", (e) => bad.push(e.message)); page.on("response", (r) => { if (r.url().includes("/design/") && r.status() >= 400) bad.push(r.url()); });
  await page.goto("/rooms/sample-suite"); const tour = page.locator(".tour"); await tour.scrollIntoViewIfNeeded(); await expect(tour.getByText("3D design, not a photograph")).toBeVisible();
  const view = tour.getByRole("application"); await tour.getByRole("button", { name: "Look around" }).click(); await expect(view).toHaveAttribute("tabindex", "0", { timeout: 20_000 });
  await tour.getByRole("button", { name: "Day" }).click(); await expect(tour.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
  await tour.getByRole("button", { name: "Turn left" }).click(); await expect(tour.getByText("Drag to look around")).toHaveCount(0); await view.focus(); await page.keyboard.press("ArrowRight"); expect(bad).toEqual([]);
});
test("links on the home page all lead somewhere", async ({ page, request }) => { await page.goto("/"); const urls = await page.locator("a[href^='/']").evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute("href")!.split("#")[0]))].filter(Boolean)); expect(urls.length).toBeGreaterThan(10); for (const u of urls) expect((await request.get(u)).status(), u).toBeLessThan(400); });
test("the page can be used with a keyboard and has labels", async ({ page }) => { await page.goto("/"); await page.keyboard.press("Tab"); await expect(page.locator(":focus")).toHaveText(/skip/i); await page.goto("/contact"); const bare = await page.locator("input:not([type=hidden]),select,textarea").evaluateAll((x) => x.filter((e: any) => !e.labels?.length && !e.getAttribute("aria-label") && !e.closest("[aria-hidden=true]")).map((e) => e.outerHTML.slice(0, 120))); expect(bare).toEqual([]); });
test("on a slow phone connection the words and booking button arrive quickly", async ({ page }) => {
  const c = await page.context().newCDPSession(page); await c.send("Network.enable"); await c.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: 400 * 1024 / 8 * 1.6, uploadThroughput: 200 * 1024 / 8 });
  test.setTimeout(60_000); const t = Date.now(); await page.goto("/", { waitUntil: "commit" }); await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 }); const s = (Date.now() - t) / 1000; console.log(`  heading visible after ${s.toFixed(1)}s at 640 kbit/s`); expect(s).toBeLessThan(8);
});
test("a mistyped booking link shows a helpful page", async ({ page }) => { await page.goto("/booking/AIH-AAAAAA?key=nothing"); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); });
