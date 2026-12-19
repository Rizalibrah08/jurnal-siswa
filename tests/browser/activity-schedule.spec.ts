import { test, expect } from "./journal-fixture";

test("admin mengatur jam dan jawaban wali terbuka tanpa memuat ulang formulir", async ({
    page,
    browser,
}, info) => {
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    let original: string | undefined;
    async function openSettings() {
        await admin
            .getByRole("button", { name: "Atur jam Maghrib", exact: true })
            .first()
            .click();
        return admin.getByRole("dialog", {
            name: "Jam buka Maghrib",
            exact: true,
        });
    }
    async function setTime(time: string) {
        const dialog = await openSettings();
        await dialog.getByLabel("Jam mulai pengisian (WIB)").fill(time);
        await dialog
            .getByRole("button", { name: "Simpan jam buka", exact: true })
            .click();
        await expect(dialog).toBeHidden();
        await expect(
            admin.getByRole("button", {
                name: "Atur jam Bakda Maghrib",
                exact: true,
            }),
        ).toHaveCount(0);
        const linkedRow = admin
            .locator(".activity-admin-list > div")
            .filter({ has: admin.getByText("Bakda Maghrib", { exact: true }) });
        await expect(linkedRow).toContainText("Mengikuti jam Maghrib");
    }
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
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
        const dialog = await openSettings();
        original = await dialog
            .getByLabel("Jam mulai pengisian (WIB)")
            .inputValue();
        await dialog.getByLabel("Jam mulai pengisian (WIB)").fill("23:59");
        await dialog
            .getByRole("button", { name: "Simpan jam buka", exact: true })
            .click();
        await expect(dialog).toBeHidden();
        await page.goto("/masuk");
        await page
            .getByLabel("Kelas", { exact: true })
            .selectOption({ label: "Kelas 8A" });
        await page
            .getByLabel("Nama siswa")
            .selectOption({ label: "Ahmad Fauzan" });
        await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
        await page.getByRole("button", { name: "Masuk", exact: true }).click();
        await page
            .getByRole("link", { name: "Isi hari ini", exact: true })
            .click();
        const dzuhur = page.getByRole("group", {
            name: "Maghrib",
            exact: true,
        });
        const murojaah = page.getByRole("group", {
            name: "Bakda Maghrib",
            exact: true,
        });
        await expect(
            dzuhur.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeDisabled();
        await expect(
            dzuhur.getByRole("button", { name: /^Belum/ }),
        ).toBeDisabled();
        await expect(dzuhur).toHaveAccessibleDescription(
            "Belum dapat diisi · Mulai 23:59 WIB",
        );
        await expect(
            murojaah.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeDisabled();
        await expect(
            murojaah.getByRole("button", { name: /^Belum/ }),
        ).toBeDisabled();
        await expect(murojaah).toHaveAccessibleDescription(
            "Belum dapat diisi · Mulai 23:59 WIB · Mengikuti Maghrib",
        );
        await expect(
            page
                .getByRole("group", { name: "Bakda Dhuha", exact: true })
                .getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeEnabled();
        await page.screenshot({
            path: `../artifacts/journal-schedule-${info.project.name}.png`,
            fullPage: true,
        });
        const originalText = await page
            .getByLabel("Testimoni wali")
            .inputValue();
        await setTime("00:00");
        await expect(
            dzuhur.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeEnabled({ timeout: 20000 });
        await expect(
            dzuhur.getByRole("button", { name: /^Belum/ }),
        ).toBeEnabled();
        await expect(
            murojaah.getByRole("button", { name: "Terlaksana", exact: true }),
        ).toBeEnabled();
        await expect(
            murojaah.getByRole("button", { name: /^Belum/ }),
        ).toBeEnabled();
        await expect(page.getByLabel("Testimoni wali")).toHaveValue(
            originalText,
        );
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        expect(errors).toEqual([]);
    } finally {
        try {
            if (original !== undefined) await setTime(original);
        } finally {
            await adminContext.close();
        }
    }
});
