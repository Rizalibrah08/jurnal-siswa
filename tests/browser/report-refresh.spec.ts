import { test, expect, type Page } from "./journal-fixture";
import { openPrayerSchedule } from "./schedule-fixture";

test("jawaban wali diperbarui pada laporan musyrif dan guru yang sudah terbuka", async ({
    page,
    browser,
}, info) => {
    test.setTimeout(90000);
    // Keep the two viewport projects from changing the same test journal.
    const studentName =
        info.project.name === "mobile" ? "Abdullah Fikri" : "Ali Zulfikar";
    const restoreSchedule = await openPrayerSchedule(browser);
    const musyrifContext = await browser.newContext({
        baseURL: "http://127.0.0.1:8001",
    });
    const teacherContext = await browser.newContext({
        baseURL: "http://127.0.0.1:8001",
    });
    const musyrif = await musyrifContext.newPage();
    const teacher = await teacherContext.newPage();
    const activity = (target: Page, name: string) =>
        target
            .locator(".activity-row")
            .filter({ has: target.getByText(name, { exact: true }) });
    async function staffLogin(target: Page, username: string, href: string) {
        await target.goto("/masuk/petugas");
        await target.getByLabel("Username").fill(username);
        await target
            .getByLabel("Password", { exact: true })
            .fill("PetugasSantri!2026");
        await target
            .getByRole("button", { name: "Masuk", exact: true })
            .click();
        await target.waitForURL("**/beranda");
        await target.goto(href);
    }
    async function answer(name: string, done: boolean) {
        await page
            .getByRole("group", { name, exact: true })
            .getByRole("button", { name: done ? /^Terlaksana$/ : /^Belum/ })
            .click();
        await expect(page.locator(".save-status")).toHaveText("Tersimpan");
    }
    try {
        await page.goto("/masuk");
        await page
            .getByLabel("Kelas", { exact: true })
            .selectOption({ label: "Kelas 8A" });
        await page
            .getByLabel("Nama siswa")
            .selectOption({ label: studentName });
        await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
        await page.getByRole("button", { name: "Masuk", exact: true }).click();
        await page
            .getByRole("link", { name: "Isi hari ini", exact: true })
            .click();
        await answer("Subuh", false);
        await answer("Membantu ibu", false);
        const href = await page
            .getByRole("link", { name: "Lihat hasil laporan", exact: true })
            .getAttribute("href");
        if (!href) throw new Error("Report link is missing");
        await staffLogin(musyrif, "ridwan", href);
        await staffLogin(teacher, "nuraini", href);
        for (const staff of [musyrif, teacher]) {
            await expect(activity(staff, "Subuh").locator(".badge")).toHaveText(
                "Belum terlaksana",
            );
            await expect(activity(staff, "Dhuha").locator(".badge")).toHaveText(
                "Belum diisi",
            );
        }
        await answer("Subuh", true);
        for (const staff of [musyrif, teacher]) {
            await expect(activity(staff, "Subuh").locator(".badge")).toHaveText(
                "Terlaksana",
                { timeout: 12000 },
            );
            await expect(
                activity(staff, "Membantu ibu").locator(".badge"),
            ).toHaveText("Belum terlaksana");
            await expect(activity(staff, "Dhuha").locator(".badge")).toHaveText(
                "Belum diisi",
            );
        }
        await teacher.screenshot({
            path: `../artifacts/ali-report-refresh-${info.project.name}.png`,
            fullPage: true,
        });
        const groups = page.locator(".answer-buttons");
        for (let index = 1; index < (await groups.count()); index++) {
            const notDone = groups
                .nth(index)
                .getByRole("button", { name: /^Belum/ });
            if ((await notDone.getAttribute("aria-pressed")) !== "true") {
                await notDone.click();
            }
            await expect(page.locator(".save-status")).toHaveText("Tersimpan");
        }
        await page
            .getByLabel("Testimoni wali")
            .fill("Uji sinkronisasi laporan Ali.");
        await page
            .getByLabel("Saran", { exact: true })
            .fill("Tetap dampingi kegiatan Ananda.");
        await page
            .getByRole("button", { name: "Kirim laporan", exact: true })
            .click();
        await expect(
            page.getByRole("dialog", { name: "Laporan berhasil dikirim" }),
        ).toBeVisible();
        await page
            .getByRole("button", { name: "Kembali ke beranda", exact: true })
            .click();
        await page
            .getByRole("link", { name: "Isi hari ini", exact: true })
            .click();
        await musyrif.getByLabel("Keputusan").selectOption("correction");
        await musyrif
            .getByLabel("Catatan koreksi")
            .fill("Catatan tinjauan belum disimpan.");
        await answer("Subuh", false);
        await expect(activity(teacher, "Subuh").locator(".badge")).toHaveText(
            "Belum terlaksana",
            { timeout: 12000 },
        );
        await expect(musyrif.getByLabel("Catatan koreksi")).toHaveValue(
            "Catatan tinjauan belum disimpan.",
        );
        await expect(activity(musyrif, "Subuh").locator(".badge")).toHaveText(
            "Terlaksana",
        );
        await musyrif.getByLabel("Catatan koreksi").fill("");
        await musyrif.getByLabel("Keputusan").selectOption("reviewed");
        await expect(activity(musyrif, "Subuh").locator(".badge")).toHaveText(
            "Belum terlaksana",
            { timeout: 12000 },
        );
        await musyrif
            .getByRole("button", { name: "Simpan tinjauan", exact: true })
            .click();
        await expect(
            musyrif.getByText("Hasil tinjauan tersimpan.", { exact: true }),
        ).toBeVisible();
    } finally {
        await musyrifContext.close();
        await teacherContext.close();
        await restoreSchedule();
    }
});
