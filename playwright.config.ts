import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173/vibe-vessel-pro/", trace: "off" },
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4173/vibe-vessel-pro/",
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: "iphone-se", use: { ...devices["iPhone SE"] } },
    { name: "iphone-15", use: { ...devices["iPhone 15"] } },
    { name: "pixel-7", use: { ...devices["Pixel 7"] } },
  ],
});
