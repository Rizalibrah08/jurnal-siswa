import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";

test("wali masuk, autosave jurnal, dan PDF tersedia", async ({
    page,
}, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk");
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByLabel("Username")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Petugas|Admin/ })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole("heading", { name: "Masuk sebagai wali santri" }),
    ).toBeVisible();
    await page.screenshot({
        path: `../artifacts/login-${info.project.name}.png`,
        fullPage: true,
    });
    await page
        .getByLabel("Kelas", { exact: true })
        .selectOption({ label: "Kelas 8A" });
    await page.getByLabel("Nama siswa").selectOption({ label: "Ahmad Fauzan" });
    await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Assalamu’alaikum, Ayah/Bunda" }),
    ).toBeVisible();
    await page.screenshot({
        path: `../artifacts/beranda-${info.project.name}.png`,
        fullPage: true,
    });
    await page.getByRole("link", { name: "Isi hari ini" }).click();
    await expect(
        page.getByRole("heading", { name: "Isi jurnal harian" }),
    ).toBeVisible();
    await page
        .getByRole("group", { name: "Subuh", exact: true })
        .getByRole("button", { name: /^Belum/ })
        .click();
    await expect(
        page.getByRole("status").filter({ hasText: "Tersimpan" }),
    ).toBeVisible();
    await page
        .getByLabel("Testimoni wali")
        .fill("Ananda belajar disiplin bersama keluarga.");
    await page.getByRole("link", { name: "Kembali ke jurnal" }).click();
    await expect(
        page.getByRole("heading", { name: "Jurnal harian", exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole("link", { name: "Unduh PDF", exact: true }),
    ).toHaveCount(0);
    await page.locator(".journal-day").first().click();
    await expect(page.getByLabel("Testimoni wali")).toHaveValue(
        "Ananda belajar disiplin bersama keluarga.",
    );
    await page
        .getByRole("link", { name: "Lihat hasil laporan", exact: true })
        .click();
    await expect(
        page.getByRole("heading", { name: "Hasil laporan harian" }),
    ).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Unduh PDF" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("laporan-santri.pdf");
    await file.saveAs(`../artifacts/laporan-${info.project.name}.pdf`);
    await page.screenshot({
        path: `../artifacts/jurnal-${info.project.name}.png`,
        fullPage: true,
    });
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
    ).toBe(true);
    await expect(
        page.getByRole("button", { name: "Kirim laporan", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Kembali ke laporan" }).click();
    await expect(
        page.getByRole("heading", { name: "Laporan Ananda" }),
    ).toBeVisible();
    await expect(page.locator(".report-day").first()).toHaveAttribute(
        "href",
        /\/laporan\/\d+$/,
    );
    await page.getByRole("tab", { name: "Rekap periode", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Rekap kegiatan", exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole("columnheader", { name: "Terlaksana", exact: true }),
    ).toBeVisible();
    await page.screenshot({
        path: `../artifacts/rekap-${info.project.name}.png`,
        fullPage: true,
    });
    expect(errors).toEqual([]);
});

test("admin mengelola data dan melihat laporan", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk/petugas");

    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Ringkasan harian" }),
    ).toBeVisible();
    await page.screenshot({
        path: `../artifacts/admin-${info.project.name}.png`,
        fullPage: true,
    });
    await page.goto("/admin/murid");
    await expect(
        page.getByRole("heading", { name: "Data murid" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Tambah murid" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Tutup", exact: true }).click();
    await page.goto("/admin/periode");
    await expect(
        page.getByRole("heading", { name: "Periode & kegiatan" }),
    ).toBeVisible();
    await page
        .getByRole("button", { name: "Daftar kegiatan", exact: true })
        .first()
        .click();
    await expect(
        page.getByText("Daftar kegiatan dikunci setelah periode dimulai."),
    ).toBeVisible();
    await page.goto("/laporan");
    await expect(
        page.getByRole("heading", { name: "Laporan siswa" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
});

test("isian kurang tetap di jurnal dan kirim berhasil kembali ke beranda", async ({
    page,
}, info) => {
    await page.goto("/masuk");
    await page
        .getByLabel("Kelas", { exact: true })
        .selectOption({ label: "Kelas 8A" });
    await page.getByLabel("Nama siswa").selectOption({ label: "Umar Faruq" });
    await page.getByLabel("Password tanggal lahir siswa").fill("15032013");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.getByRole("link", { name: "Isi hari ini" }).click();
    await expect(
        page.getByRole("heading", { name: "Isi jurnal harian", exact: true }),
    ).toBeVisible();
    const answers = page
        .locator(".answer-buttons")
        .getByRole("button", { name: /^Belum/ });
    for (let i = 0; i < (await answers.count()); i++) {
        await answers.nth(i).click();
        await expect(page.locator(".save-status")).toHaveText("Tersimpan");
    }
    await page.getByLabel("Testimoni wali").fill("");
    await page.getByLabel("Saran", { exact: true }).fill("");
    await page
        .getByRole("button", { name: "Kirim laporan", exact: true })
        .click();
    const popup = page.getByRole("dialog", {
        name: "Laporan belum bisa dikirim",
    });
    await expect(popup).toBeVisible();
    await expect(popup.getByText("Testimoni wali belum diisi.")).toBeVisible();
    await expect(popup.getByText("Saran belum diisi.")).toBeVisible();
    await expect(page).toHaveURL(/\/jurnal\/\d+$/);
    await page.screenshot({
        path: `../artifacts/pop-up-${info.project.name}.png`,
    });
    await popup.getByRole("button", { name: "Lengkapi isian" }).click();
    await expect(page.getByLabel("Testimoni wali")).toBeFocused();
    await page
        .getByLabel("Testimoni wali")
        .fill("Ananda didampingi belajar di rumah.");
    await page
        .getByLabel("Saran", { exact: true })
        .fill("Terus dampingi dengan kegiatan teratur.");
    await page
        .getByRole("button", { name: "Kirim laporan", exact: true })
        .click();
    await expect(
        page.getByRole("dialog", { name: "Laporan berhasil dikirim" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Kembali ke beranda" }).click();
    await expect(page).toHaveURL(/\/beranda$/);
    await expect(page.locator(".daily-hero")).toContainText("Lengkap");
    await page.getByRole("link", { name: "Isi hari ini" }).click();
    await expect(page.getByLabel("Testimoni wali")).toHaveValue(
        "Ananda didampingi belajar di rumah.",
    );
    await expect(
        page.getByText("Menunggu tinjauan", { exact: true }),
    ).toBeVisible();
    await page
        .getByRole("button", { name: "Laporan terkirim", exact: true })
        .click();
    const successPopup = page.getByRole("dialog", {
        name: "Laporan berhasil dikirim",
    });
    await expect(successPopup).toBeVisible();
    await successPopup
        .getByRole("button", { name: "Tutup", exact: true })
        .click();
    await expect(page).toHaveURL(/\/beranda$/);
});

test("akses petugas terbuka setelah lima klik logo sekolah", async ({
    page,
}) => {
    await page.goto("/masuk");
    const logo = page.getByRole("button", {
        name: "Logo sekolah",
        exact: true,
    });
    for (let i = 0; i < 4; i++) await logo.click({ timeout: 2000 });
    await expect(page).toHaveURL(/\/masuk$/);
    await expect(page.getByLabel("Username")).toHaveCount(0);
    await logo.click();
    await expect(page).toHaveURL(/\/masuk\/petugas$/);
    await expect(
        page.getByRole("heading", { name: "Masuk sebagai petugas" }),
    ).toBeVisible();
    await expect(page.getByLabel("Username")).toBeVisible();
});

test("admin mengganti logo dan akses lima klik tetap berfungsi", async ({
    page,
    browser,
}, info) => {
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Ringkasan harian" }),
    ).toBeVisible();
    await page.goto("/admin/pengaturan");
    await expect(
        page.getByRole("heading", { name: "Pengaturan sekolah" }),
    ).toBeVisible();
    const previousLogo = page.locator("aside .brand img");
    const previousUrl = (await previousLogo.count())
        ? await previousLogo.getAttribute("src")
        : null;
    const previousBytes = previousUrl
        ? await (await page.request.get(previousUrl)).body()
        : null;
    const buffer = execFileSync("php", [
        "-d",
        "extension=gd",
        "-r",
        "$image=imagecreatetruecolor(64,64); imagefill($image,0,0,imagecolorallocate($image,19,131,77)); imagepng($image);",
    ]);
    const publicContext = await browser.newContext({
        viewport: page.viewportSize() ?? { width: 1280, height: 720 },
        isMobile: info.project.name === "mobile",
    });
    try {
        await page.getByLabel("Pilih logo sekolah").setInputFiles({
            name: "logo-uji.png",
            mimeType: "image/png",
            buffer,
        });
        await expect(page.getByAltText("Pratinjau logo baru")).toBeVisible();
        await page
            .getByRole("button", { name: "Simpan logo", exact: true })
            .click();
        await expect(
            page.getByText("Logo sekolah berhasil diperbarui."),
        ).toBeVisible();
        await expect(page.locator("aside .brand img")).toHaveAttribute(
            "src",
            /logo-sekolah/,
        );
        const guest = await publicContext.newPage();
        await guest.goto("http://127.0.0.1:8000/masuk");
        const logo = guest.getByRole("button", {
            name: "Logo sekolah",
            exact: true,
        });
        await expect(logo.getByAltText("Logo sekolah")).toBeVisible();
        for (let i = 0; i < 5; i++) await logo.click();
        await expect(guest).toHaveURL(/\/masuk\/petugas$/);
    } finally {
        await publicContext.close();
        if (previousBytes) {
            await page.getByLabel("Pilih logo sekolah").setInputFiles({
                name: "logo-asli.png",
                mimeType: "image/png",
                buffer: previousBytes,
            });
            await page
                .getByRole("button", { name: "Simpan logo", exact: true })
                .click();
            await expect(
                page.getByText("Logo sekolah berhasil diperbarui."),
            ).toBeVisible();
        } else {
            page.once("dialog", (dialog) => dialog.accept());
            await page
                .getByRole("button", { name: "Gunakan logo bawaan" })
                .click();
            await expect(
                page.getByText("Logo bawaan digunakan kembali."),
            ).toBeVisible();
        }
    }
});

test("musyrif meninjau melalui halaman hasil laporan", async ({ page }) => {
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("ridwan");
    await page
        .getByLabel("Password", { exact: true })
        .fill("PetugasSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Ringkasan harian" }),
    ).toBeVisible();
    await page.goto("/laporan?status=pending");
    const row = page.getByRole("row").filter({ hasText: "Umar Faruq" });
    await row.getByRole("link", { name: "Lihat hasil" }).first().click();
    await expect(
        page.getByRole("heading", { name: "Hasil laporan harian" }),
    ).toBeVisible();
    await expect(
        page.getByRole("group", { name: "Subuh", exact: true }),
    ).toHaveCount(0);
    await page
        .getByRole("button", { name: "Simpan tinjauan", exact: true })
        .click();
    await expect(page.getByText("Hasil tinjauan tersimpan.")).toBeVisible();
    await expect(
        page.locator(".badge").filter({ hasText: "Sudah ditinjau" }),
    ).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Simpan tinjauan", exact: true }),
    ).toHaveCount(0);
});

test("wali kelas membaca ringkasan per siswa dan rincian per tanggal", async ({
    page,
}, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("nuraini");
    await page
        .getByLabel("Password", { exact: true })
        .fill("PetugasSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "Ringkasan harian" }),
    ).toBeVisible();
    await page.goto("/laporan");
    await expect(
        page.getByRole("heading", { name: "Ringkasan per siswa", exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole("link", {
            name: "Lihat rincian Ahmad Fauzan",
            exact: true,
        }),
    ).toHaveCount(1);
    await expect(page.getByText("Yusuf Ramadhan", { exact: true })).toHaveCount(
        0,
    );
    await page.screenshot({
        path: `../artifacts/wali-kelas-sesudah-${info.project.name}.png`,
        fullPage: true,
    });
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
    ).toBe(true);
    await page.getByLabel("Cari siswa").fill("Ahmad");
    await expect(
        page.getByRole("link", { name: /^Lihat rincian/ }),
    ).toHaveCount(1);
    await page
        .getByRole("link", { name: "Lihat rincian Ahmad Fauzan", exact: true })
        .click();
    await expect(
        page.getByRole("heading", {
            name: "Laporan Ahmad Fauzan",
            exact: true,
        }),
    ).toBeVisible();
    await expect(
        page.getByRole("heading", { name: "Jurnal per tanggal", exact: true }),
    ).toBeVisible();
    await page
        .getByRole("link", { name: "Buka laporan", exact: true })
        .first()
        .click();
    await expect(
        page.getByRole("heading", { name: "Hasil laporan harian" }),
    ).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Simpan tinjauan", exact: true }),
    ).toHaveCount(0);
    await expect(
        page.getByRole("button", { name: "Buka jurnal", exact: true }),
    ).toHaveCount(0);
    await page
        .getByRole("link", { name: "Kembali ke laporan", exact: true })
        .click();
    await expect(
        page.getByRole("heading", {
            name: "Laporan Ahmad Fauzan",
            exact: true,
        }),
    ).toBeVisible();
    await page
        .getByRole("tab", { name: "Rekap kegiatan siswa", exact: true })
        .click();
    await expect(
        page.getByRole("heading", { name: "Rekap kegiatan", exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole("columnheader", { name: "Belum diisi", exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
});
