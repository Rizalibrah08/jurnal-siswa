import { test, expect } from "./journal-fixture";
import { openPrayerSchedule } from "./schedule-fixture";

test.use({ actionTimeout: 15000 });

test("haid mengunci sholat dan jawaban bisa dikembalikan menjadi belum diisi", async ({
    page,
    browser,
}, info) => {
    test.setTimeout(120000);
    const restoreSchedule = await openPrayerSchedule(browser);
    const adminContext = await browser.newContext({
        baseURL: "http://127.0.0.1:8001",
    });
    const admin = await adminContext.newPage();
    const name =
        info.project.name === "mobile" ? "Yusuf Ramadhan" : "Ibrahim Hakim";
    let originalGender: string | undefined;
    async function editStudent() {
        await admin.goto("/admin/murid");
        await admin
            .getByRole("row")
            .filter({ hasText: name })
            .getByRole("button", { name: "Ubah", exact: true })
            .click();
        return admin.getByRole("dialog", { name: "Ubah murid", exact: true });
    }
    async function saved() {
        await expect(
            page.getByRole("status").filter({ hasText: "Tersimpan" }),
        ).toBeVisible();
    }
    try {
        await admin.goto("/masuk/petugas");
        await admin.getByLabel("Username").fill("admin");
        await admin
            .getByLabel("Password", { exact: true })
            .fill("AdminSantri!2026");
        await admin.getByRole("button", { name: "Masuk", exact: true }).click();
        await admin.waitForURL("**/beranda");
        const dialog = await editStudent();
        originalGender = await dialog.getByLabel("Jenis kelamin").inputValue();
        await dialog.getByLabel("Jenis kelamin").selectOption("female");
        await dialog.getByRole("button", { name: "Simpan murid" }).click();
        await expect(dialog).toBeHidden();
        await page.goto("/masuk");
        await page
            .getByLabel("Kelas", { exact: true })
            .selectOption({ label: "Kelas 9A" });
        await page.getByLabel("Nama siswa").selectOption({ label: name });
        await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
        await page.getByRole("button", { name: "Masuk", exact: true }).click();
        await page
            .getByRole("link", { name: "Isi hari ini", exact: true })
            .click();
        const prayer = page.getByRole("group", { name: "Subuh", exact: true });
        const other = page.getByRole("group", {
            name: "Bakda Dhuha",
            exact: true,
        });
        for (const label of ["Terlaksana", /^Belum/]) {
            const button = other.getByRole("button", {
                name: label,
                exact: true,
            });
            await button.click();
            await saved();
            await expect(button).toHaveAttribute("aria-pressed", "true");
            await button.click();
            await saved();
            await expect(other.locator("button.selected")).toHaveCount(0);
            await page.reload();
            await expect(other.locator("button.selected")).toHaveCount(0);
        }
        await prayer
            .getByRole("button", { name: "Terlaksana", exact: true })
            .click();
        await saved();
        await page.getByLabel("Haid", { exact: true }).check();
        await saved();
        for (const name of [
            "Subuh",
            "Dzuhur",
            "Asar",
            "Maghrib",
            "Isya",
            "Sunnah Rawatib",
            "Tahajud",
            "Dhuha",
        ]) {
            const group = page.getByRole("group", { name, exact: true });
            await expect(
                group.getByRole("button", { name: "Terlaksana", exact: true }),
            ).toBeDisabled();
            await expect(
                group.getByRole("button", {
                    name: /^Belum/,
                    exact: true,
                }),
            ).toBeDisabled();
        }
        await expect(
            other.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeEnabled();
        await page.reload();
        await expect(page.getByLabel("Haid", { exact: true })).toBeChecked();
        await expect(
            prayer.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeDisabled();
        await page.screenshot({
            path: `../artifacts/journal-haid-${info.project.name}.png`,
            fullPage: true,
        });
        await page.getByLabel("Haid", { exact: true }).uncheck();
        await saved();
        await expect(
            prayer.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeEnabled();
        await expect(
            prayer.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");
    } finally {
        try {
            if (originalGender !== undefined) {
                const dialog = await editStudent();
                await dialog
                    .getByLabel("Jenis kelamin")
                    .selectOption(originalGender);
                await dialog
                    .getByRole("button", { name: "Simpan murid" })
                    .click();
                await expect(dialog).toBeHidden();
            }
        } finally {
            await adminContext.close();
            await restoreSchedule();
        }
    }
});
