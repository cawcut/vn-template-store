import { defineConfig } from "@playwright/test";
import config from "./playwright.config";
import { webURL } from "./e2e/support/environment.js";

process.env.E2E_ANALYTICS = "production";
const servers = config.webServer as {
  command: string;
  url: string;
  reuseExistingServer: boolean;
  timeout: number;
}[];
export default defineConfig({
  ...config,
  testMatch: "**/analytics.spec.ts",
  webServer: [
    servers[0],
    {
      command: "node e2e/support/analytics-frontend.mjs",
      url: webURL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
