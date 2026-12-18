import { test, expect, type Page } from "@playwright/test";

async function login(page: Page, username: string) {
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill(username);
    await page
        .getByLabel("Password", { exact: true })
        .fill(username === "admin" ? "AdminSantri!2026" : "PetugasSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/beranda$/);
}

test("admin mengedit kelas dan halaqoh dengan dua musyrif", async ({
    page,
    browser,
}, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await login(page, "admin");
    await page.goto("/admin/kelompok");
    await page
        .getByRole("button", { name: "Ubah Kelas 8A", exact: true })
        .click();
    let dialog = page.getByRole("dialog", { name: "Ubah kelas", exact: true });
    await expect(dialog.getByLabel("Nama kelompok")).toHaveValue("Kelas 8A");
    await dialog.getByLabel("Nama kelompok").fill("Kelas 8A Diperbarui");
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(
        page.getByRole("button", {
            name: "Ubah Kelas 8A Diperbarui",
            exact: true,
        }),
    ).toBeVisible();
    await page
        .getByRole("button", { name: "Ubah Al Fatih", exact: true })
        .click();
    dialog = page.getByRole("dialog", { name: "Ubah halaqoh", exact: true });
    await dialog.getByLabel("Nama kelompok").fill("Al Fatih Bersama");
    await dialog
        .getByLabel("Musyrif kedua (opsional)")
        .selectOption({ label: "Ustaz Hasan" });
    await page.screenshot({
        path: `../artifacts/group-edit-${info.project.name}.png`,
        fullPage: true,
    });
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    const halaqah = page.getByRole("region", {
        name: "Halaqoh Al Fatih Bersama",
        exact: true,
    });
    await expect(halaqah).toContainText("Ustaz M. Ridwan");
    await expect(halaqah).toContainText("Ustaz Hasan");
    const staffContext = await browser.newContext();
    const staffPage = await staffContext.newPage();
    await login(staffPage, "hasan");
    await staffPage.goto("/laporan");
    await expect(
        staffPage
            .getByLabel("Filter halaqoh", { exact: true })
            .getByRole("option", { name: "Al Fatih Bersama", exact: true }),
    ).toHaveCount(1);
    await staffContext.close();
    await halaqah
        .getByRole("button", { name: "Ubah Al Fatih Bersama", exact: true })
        .click();
    await dialog.getByLabel("Nama kelompok").fill("Al Fatih");
    await dialog.getByLabel("Musyrif kedua (opsional)").selectOption("");
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await page
        .getByRole("button", { name: "Ubah Kelas 8A Diperbarui", exact: true })
        .click();
    dialog = page.getByRole("dialog", { name: "Ubah kelas", exact: true });
    await dialog.getByLabel("Nama kelompok").fill("Kelas 8A");
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("admin menonaktifkan dan mengaktifkan kembali akun petugas", async ({
    page,
    browser,
}) => {
    await login(page, "admin");
    await page.goto("/admin/petugas");
    const row = page.getByRole("row").filter({ hasText: "hasan" });
    await row.getByRole("button", { name: "Ubah", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Ubah petugas" });
    await dialog.getByLabel("Akun aktif").uncheck();
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText("Nonaktif");
    const staffContext = await browser.newContext();
    const staffPage = await staffContext.newPage();
    await staffPage.goto("/masuk/petugas");
    await staffPage.getByLabel("Username").fill("hasan");
    await staffPage
        .getByLabel("Password", { exact: true })
        .fill("PetugasSantri!2026");
    await staffPage.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(staffPage.getByRole("alert")).toBeVisible();
    await expect(staffPage).toHaveURL(/\/masuk\/petugas$/);
    await staffContext.close();
    await row.getByRole("button", { name: "Ubah", exact: true }).click();
    await dialog.getByLabel("Akun aktif").check();
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
        row.getByRole("cell", { name: "Aktif", exact: true }),
    ).toBeVisible();
});
