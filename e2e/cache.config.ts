import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./public",
  testMatch: ["cache-lifecycle.spec.ts", "auto-publish-uses.spec.ts"],
  workers: 1,
  timeout: 120_000,
  outputDir: "../test-results/cache",
  reporter: [
    ["list"],
    ["json", { outputFile: "../test-results/cache-results.json" }],
  ],
  use: { browserName: "chromium", trace: "off", screenshot: "only-on-failure" },
});
