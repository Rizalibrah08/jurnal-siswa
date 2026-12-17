import type { Browser } from "@playwright/test";

// Submission tests need all prayer windows open, regardless of the wall clock.
// Change the demo period through the admin UI and restore its settings afterwards.
export async function openPrayerSchedule(browser: Browser) {
    const context = await browser.newContext();
    const admin = await context.newPage();
    const original: Record<string, string> = {};
    async function setTime(name: string, time?: string) {
        await admin
            .getByRole("button", { name: `Atur jam ${name}`, exact: true })
            .first()
            .click();
        const dialog = admin.getByRole("dialog", {
            name: `Jam buka ${name}`,
            exact: true,
        });
        const input = dialog.getByLabel("Jam mulai pengisian (WIB)");
        if (time === undefined) original[name] = await input.inputValue();
        await input.fill(time ?? "00:00");
        await dialog
            .getByRole("button", { name: "Simpan jam buka", exact: true })
            .click();
        await dialog.waitFor({ state: "hidden" });
    }
    async function restore() {
        try {
            for (const [name, time] of Object.entries(original))
                await setTime(name, time);
        } finally {
            await context.close();
        }
    }
    try {
        await admin.goto("http://127.0.0.1:8001/masuk/petugas");
        await admin.getByLabel("Username").fill("admin");
        await admin
            .getByLabel("Password", { exact: true })
            .fill("AdminSantri!2026");
        await admin.getByRole("button", { name: "Masuk", exact: true }).click();
        await admin.waitForURL("**/beranda");
        await admin.goto("http://127.0.0.1:8001/admin/periode");
        await admin
            .getByRole("button", { name: "Daftar kegiatan", exact: true })
            .first()
            .click();
        for (const name of ["Subuh", "Dzuhur", "Asar", "Maghrib", "Isya"])
            await setTime(name);
        return restore;
    } catch (error) {
        await restore();
        throw error;
    }
}
