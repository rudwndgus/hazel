import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  use: {
    baseURL: process.env.HAZEL_TEST_URL || "http://127.0.0.1:5173/hazel/",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  reporter: "list",
  webServer: process.env.HAZEL_TEST_URL
    ? undefined
    : {
        command: "npm run dev -- --port 5173",
        env: { VITE_LOCAL_ONLY: "true" },
        url: "http://127.0.0.1:5173/hazel/",
        reuseExistingServer: true,
      },
});
