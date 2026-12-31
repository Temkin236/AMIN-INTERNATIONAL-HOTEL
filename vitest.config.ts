import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
const src = fileURLToPath(new URL("./src", import.meta.url));
// Integration tests rebuild this database from nothing on every run, so it must be a throwaway one.
const db = process.env.TEST_DATABASE_URL ?? "postgres://hotel:hotel@localhost:5432/hotel_test";
if (!/test/.test(new URL(db).pathname)) throw new Error("TEST_DATABASE_URL must name a database with 'test' in it. It is wiped on every run.");
const env = { DATABASE_URL: db, APP_URL: "http://hotel.test", PAYMENTS_SANDBOX: "1", SANDBOX_SECRET: "test-only", CHAPA_SECRET_KEY: "CHASECK_TEST-not-real", CHAPA_WEBHOOK_SECRET: "hook-secret", CHAPA_BASE_URL: "http://127.0.0.1:8899/v1", CRON_SECRET: "cron-test", STORAGE_DIR: "/tmp/hotel-test-uploads" };
export default defineConfig({
  resolve: { alias: { "@": src } },
  test: { projects: [
    { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
    { extends: true, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], env, globalSetup: "tests/integration/setup.ts", fileParallelism: false, testTimeout: 20_000, hookTimeout: 40_000 } },
  ] },
});
