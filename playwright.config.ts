import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
    testDir: "./tests/browser",
    fullyParallel: false,
    workers: 1,
    timeout: 60000,
    use: {
        baseURL: "http://127.0.0.1:8001",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    webServer: {
        command:
            "powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/browser/start-server.ps1",
        url: "http://127.0.0.1:8001/masuk",
        reuseExistingServer: false,
        timeout: 120000,
    },
    projects: [
        { name: "desktop", use: { ...devices["Desktop Chrome"] } },
        {
            name: "mobile",
            use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
        },
    ],
    reporter: "list",
});
