import { defineConfig } from "@playwright/test";
const ip = () => `10.9.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`; // each run counts as its own visitor for the booking limit
// Point BASE_URL at a site with the demo data loaded. Never at production: these tests make bookings.
export default defineConfig({
  testDir: "tests/e2e", timeout: 30_000, workers: 2, reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", actionTimeout: 9000, extraHTTPHeaders: { "x-forwarded-for": ip() }, trace: "retain-on-failure", reducedMotion: "reduce", launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } } as any,
  projects: [{ name: "desktop", use: { viewport: { width: 1440, height: 900 } }, testIgnore: /speed/ }, { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, testMatch: /guest|pages|speed/ }],
});
