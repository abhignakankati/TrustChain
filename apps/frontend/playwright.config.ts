import { existsSync } from "fs";
import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PW_PORT || "5174";
const BASE_URL = `http://localhost:${PORT}`;
const isWin = process.platform === "win32";
const winChromePath = isWin
  ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
  : "/mnt/c/Progra~1/Google/Chrome/Application/chrome.exe";
const useWinChrome = isWin || (!existsSync("/usr/lib/x86_64-linux-gnu/libnspr4.so") && existsSync(winChromePath));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(useWinChrome ? { launchOptions: { executablePath: winChromePath } } : {}),
      },
    },
  ],
  webServer: isWin
    ? undefined
    : {
        command: `VITE_DEMO_MODE=true pnpm dev --port ${PORT} --strictPort`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
