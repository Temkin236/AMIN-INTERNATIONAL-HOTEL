import { expect, test } from "@playwright/test";
for (const u of ["/", "/rooms", "/discover", "/book"]) test(`${u} is fast and steady on a mid-range phone`, async ({ page }) => {
  const c = await page.context().newCDPSession(page); await c.send("Network.enable"); await c.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => { const w = window as any; w.__l = 0; w.__c = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__l = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) w.__c += e.value; }).observe({ type: "layout-shift", buffered: true }); });
  await page.goto(u); await page.waitForTimeout(2500); const r = await page.evaluate(() => ({ lcp: (window as any).__l / 1000, cls: (window as any).__c, kb: performance.getEntriesByType("resource").reduce((a, e: any) => a + e.transferSize, 0) / 1024 }));
  console.log(`  ${u}: largest content ${r.lcp.toFixed(1)} s, layout shift ${r.cls.toFixed(3)}, ${r.kb.toFixed(0)} KB`); expect(r.lcp).toBeLessThan(4); expect(r.cls).toBeLessThan(0.1);
});
