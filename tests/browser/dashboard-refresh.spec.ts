import { test, expect, type Page } from "./journal-fixture";
import { openPrayerSchedule } from "./schedule-fixture";

const sentCount = (page: Page) =>
    page
        .locator("section.card")
        .filter({
            has: page.getByRole("heading", {
                name: "Laporan terkirim",
                exact: true,
            }),
        })
        .locator(".big-stat strong");

test("ringkasan petugas mengikuti autosave dan pengiriman wali tanpa kehilangan filter", async ({
    page,
    browser,
}, info) => {
    test.setTimeout(90000);
    const studentName =
        info.project.name === "mobile"
            ? "Muhammad Rafi Pratama"
            : "Zaid Alfarizi";
    const restoreSchedule = await openPrayerSchedule(browser);
    const staffContexts = [];
    const staffPages = [];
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
        for (const [username, password, label] of [
            ["admin", "AdminSantri!2026", "Harian"],
            ["ridwan", "PetugasSantri!2026", "Mingguan"],
            ["nuraini", "PetugasSantri!2026", "Bulanan"],
        ]) {
            const context = await browser.newContext({
                baseURL: "http://127.0.0.1:8001",
                viewport: page.viewportSize() ?? undefined,
                isMobile: info.project.name === "mobile",
            });
            staffContexts.push(context);
            const staff = await context.newPage();
            await staff.goto("/masuk/petugas");
            await staff.getByLabel("Username").fill(username);
            await staff.getByLabel("Password", { exact: true }).fill(password);
            await staff
                .getByRole("button", { name: "Masuk", exact: true })
                .click();
            await staff.waitForURL("**/beranda");
            await staff
                .getByRole("button", { name: label, exact: true })
                .click();
            await expect(
                staff.getByRole("heading", {
                    name: `Ringkasan ${label.toLowerCase()}`,
                    exact: true,
                }),
            ).toBeVisible();
            const dateFilter = staff.getByLabel("Tanggal acuan", {
                exact: true,
            });
            if (label === "Bulanan") {
                const anchor =
                    (await dateFilter.inputValue()).slice(0, 8) + "01";
                await dateFilter.fill(anchor);
                await staff
                    .getByRole("button", { name: "Tampilkan", exact: true })
                    .click();
                await expect(staff).toHaveURL(new RegExp(`date=${anchor}`));
            }
            staffPages.push({
                page: staff,
                label,
                anchor: await dateFilter.inputValue(),
                complete: Number(
                    await staff
                        .locator(".chart-legend p")
                        .first()
                        .locator("strong")
                        .innerText(),
                ),
                sent: Number(await sentCount(staff).innerText()),
            });
        }
        const teacher = staffPages[2];
        const pendingDate = teacher.anchor.slice(0, 8) + "02";
        await teacher.page
            .getByLabel("Tanggal acuan", { exact: true })
            .fill(pendingDate);
        const answers = page
            .locator(".answer-buttons")
            .getByRole("button", { name: /^Belum/ });
        for (let index = 0; index < (await answers.count()); index++) {
            await answers.nth(index).click();
            await expect(page.locator(".save-status")).toHaveText("Tersimpan");
        }
        await page
            .getByLabel("Testimoni wali")
            .fill("Uji pembaruan ringkasan petugas.");
        await page
            .getByLabel("Saran", { exact: true })
            .fill("Terus dampingi kegiatan Ananda.");
        for (const staff of staffPages.slice(0, 2)) {
            await expect(
                staff.page.locator(".chart-legend p").first().locator("strong"),
            ).toHaveText(String(staff.complete + 1), { timeout: 12000 });
            await expect(sentCount(staff.page)).toHaveText(String(staff.sent));
        }
        await expect(
            teacher.page.getByLabel("Tanggal acuan", { exact: true }),
        ).toHaveValue(pendingDate);
        await expect(
            teacher.page.locator(".chart-legend p").first().locator("strong"),
        ).toHaveText(String(teacher.complete));
        await teacher.page
            .getByLabel("Tanggal acuan", { exact: true })
            .fill(teacher.anchor);
        await expect(
            teacher.page.locator(".chart-legend p").first().locator("strong"),
        ).toHaveText(String(teacher.complete + 1), { timeout: 12000 });
        await page
            .getByRole("button", { name: "Kirim laporan", exact: true })
            .click();
        await expect(
            page.getByRole("dialog", { name: "Laporan berhasil dikirim" }),
        ).toBeVisible();
        for (const staff of staffPages) {
            await expect(sentCount(staff.page)).toHaveText(
                String(staff.sent + 1),
                { timeout: 12000 },
            );
            await expect(
                staff.page.getByRole("button", {
                    name: staff.label,
                    exact: true,
                }),
            ).toHaveAttribute("aria-pressed", "true");
            await expect(
                staff.page.getByLabel("Tanggal acuan", { exact: true }),
            ).toHaveValue(staff.anchor);
            expect(
                await staff.page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
        }
        await teacher.page.screenshot({
            path: `../artifacts/dashboard-auto-refresh-${info.project.name}.png`,
            fullPage: true,
        });
    } finally {
        for (const context of staffContexts) await context.close();
        await restoreSchedule();
    }
});
