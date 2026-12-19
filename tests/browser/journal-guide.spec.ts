import { test, expect, type Page } from "@playwright/test";

async function settled(page: Page) {
    await expect(page.locator(".journal-tour")).toHaveAttribute(
        "aria-busy",
        "false",
    );
    await expect
        .poll(() =>
            page
                .locator(".journal-tour-popup")
                .evaluate(
                    (element) =>
                        element
                            .getAnimations()
                            .filter(
                                (animation) =>
                                    animation.playState === "running",
                            ).length,
                ),
        )
        .toBe(0);
}

async function login(page: Page, name = "Ahmad Fauzan") {
    await page.goto("/masuk");
    await page
        .getByLabel("Kelas", { exact: true })
        .selectOption({ label: "Kelas 8A" });
    await page.getByLabel("Nama siswa").selectOption({ label: name });
    await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL("**/beranda");
}

test("tur menyorot dashboard lalu bagian jurnal tanpa mengubah isian", async ({
    page,
}, info) => {
    const writes: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
        if (/\/jurnal\/\d+/.test(request.url()) && request.method() !== "GET")
            writes.push(request.url());
    });
    await login(page);
    const tour = page.getByRole("dialog", { name: "Panduan pengisian jurnal" });
    await expect(tour).toBeVisible();
    await expect(tour).toContainText("Mulai dari sini");
    await settled(page);
    const target = page.locator("[data-guide='today']");
    const ring = page.locator(".journal-tour-highlight");
    const box = await target.boundingBox();
    const highlight = await ring.boundingBox();
    expect(box).not.toBeNull();
    expect(highlight!.x).toBeLessThanOrEqual(box!.x);
    expect(highlight!.y).toBeLessThanOrEqual(box!.y);
    expect(highlight!.width).toBeGreaterThanOrEqual(box!.width);
    await page.screenshot({
        path: `../artifacts/journal-tour-dashboard-${info.project.name}.png`,
    });
    await target.click();
    await page.waitForURL(/\/jurnal\/\d+$/);
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await expect(
        tour.getByRole("button", { name: "Lanjutkan", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
        tour.getByRole("button", { name: "Tutup panduan", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
        tour.getByRole("button", { name: "Lanjutkan", exact: true }),
    ).toBeFocused();
    await page.reload();
    await expect(tour).toContainText("Periksa tanggal jurnal");
    const titles = [
        "Pilih jawaban kegiatan",
        "Foto murojaah",
        "Testimoni wali",
        "Saran pendampingan",
        "Kirim laporan",
    ];
    for (const title of titles) {
        await tour
            .getByRole("button", { name: "Lanjutkan", exact: true })
            .click();
        await expect(
            tour.getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
        await settled(page);
        const bounds = await tour.boundingBox();
        const viewport = page.viewportSize()!;
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
            viewport.width + 1,
        );
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(
            viewport.height + 1,
        );
        const highlighted = await ring.boundingBox();
        expect(
            bounds!.y >= highlighted!.y + highlighted!.height ||
                bounds!.y + bounds!.height <= highlighted!.y,
        ).toBe(true);
    }
    await page.screenshot({
        path: `../artifacts/journal-tour-send-${info.project.name}.png`,
    });
    await tour.getByRole("button", { name: "Selesai", exact: true }).click();
    await expect(tour).not.toBeVisible();
    await page.reload();
    await expect(tour).not.toBeVisible();
    await page.goto("/beranda");
    await expect(tour).not.toBeVisible();
    await page
        .getByRole("button", { name: "Panduan pengisian", exact: true })
        .click();
    await expect(tour).toContainText("Mulai dari sini");
    await tour
        .getByRole("button", { name: "Tutup panduan", exact: true })
        .click();
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
});

test("Lanjutkan membuka jurnal dan panduan dapat diulang serta ditutup dengan keyboard", async ({
    page,
}) => {
    await login(page);
    const tour = page.getByRole("dialog", { name: "Panduan pengisian jurnal" });
    await tour.getByRole("button", { name: "Lanjutkan", exact: true }).click();
    await page.waitForURL(/\/jurnal\/\d+$/);
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await tour.getByRole("button", { name: "Lanjutkan", exact: true }).click();
    await expect(tour).toContainText("Pilih jawaban kegiatan");
    await tour.getByRole("button", { name: "Kembali", exact: true }).click();
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await page.keyboard.press("Escape");
    await expect(tour).not.toBeVisible();
    const help = page.getByRole("button", {
        name: "Panduan pengisian",
        exact: true,
    });
    await help.click();
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await page.setViewportSize({ width: 320, height: 740 });
    for (let i = 0; i < 6; i++) {
        await expect(tour).toBeVisible();
        await settled(page);
        expect(
            await tour.evaluate(
                (element) => element.scrollWidth <= element.clientWidth,
            ),
        ).toBe(true);
        const bounds = await tour.boundingBox();
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(321);
        if (i < 5)
            await tour
                .getByRole("button", { name: "Lanjutkan", exact: true })
                .click();
    }
    await page.keyboard.press("Escape");
    await expect(help).toBeFocused();
    await page.reload();
    await expect(tour).not.toBeVisible();
});

test("tur menghormati preferensi gerakan dikurangi", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await login(page);
    await settled(page);
    const tour = page.getByRole("dialog", { name: "Panduan pengisian jurnal" });
    expect(
        await page
            .locator(".journal-tour-highlight")
            .evaluate(
                (element) => getComputedStyle(element).transitionDuration,
            ),
    ).toBe("0s");
    await tour.getByRole("button", { name: "Lanjutkan", exact: true }).click();
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await settled(page);
    await page.keyboard.press("Escape");
    await expect(tour).not.toBeVisible();
});

test("storage diblokir tur tetap tersambung dari dashboard dan bisa ditutup", async ({
    page,
}) => {
    await page.addInitScript(() => {
        Storage.prototype.getItem = () => {
            throw new Error("Storage blocked");
        };
        Storage.prototype.setItem = () => {
            throw new Error("Storage blocked");
        };
    });
    await login(page);
    const tour = page.getByRole("dialog", { name: "Panduan pengisian jurnal" });
    await tour.getByRole("button", { name: "Lanjutkan", exact: true }).click();
    await expect(tour).toContainText("Periksa tanggal jurnal");
    await tour
        .getByRole("button", { name: "Tutup panduan", exact: true })
        .click();
    await expect(tour).not.toBeVisible();
});

test("tutup diingat per santri dan petugas tidak mendapat tur", async ({
    page,
}) => {
    await login(page);
    const tour = page.getByRole("dialog", { name: "Panduan pengisian jurnal" });
    await tour
        .getByRole("button", { name: "Tutup panduan", exact: true })
        .click();
    await page.reload();
    await expect(tour).not.toBeVisible();
    await page.goto("/akun");
    await page
        .getByRole("main")
        .getByRole("button", { name: "Keluar dari akun", exact: true })
        .click();
    await login(page, "Muhammad Rafi Pratama");
    await expect(tour).toBeVisible();
    await page.keyboard.press("Escape");
    await page.goto("/akun");
    await page
        .getByRole("main")
        .getByRole("button", { name: "Keluar dari akun", exact: true })
        .click();
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL("**/beranda");
    await expect(tour).toHaveCount(0);
    await expect(
        page.getByRole("button", { name: "Panduan pengisian", exact: true }),
    ).toHaveCount(0);
});
