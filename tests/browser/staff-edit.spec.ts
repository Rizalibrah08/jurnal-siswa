import { test, expect } from "@playwright/test";

test("admin mengubah petugas dan form tambah tetap kosong", async ({
    page,
}, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/beranda$/);
    await page.goto("/admin/petugas");
    const row = page.getByRole("row").filter({ hasText: "hasan" });
    await row.getByRole("button", { name: "Ubah", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Ubah petugas" });
    await expect(dialog.getByLabel("Nama lengkap")).toHaveValue("Ustaz Hasan");
    await expect(dialog.getByLabel("Username")).toHaveValue("hasan");
    await expect(dialog.getByLabel("Musyrif", { exact: true })).toBeChecked();
    await dialog.getByLabel("Nama lengkap").fill("Ustaz Hasan Diperbarui");
    await dialog.getByLabel("Username").fill("admin");
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
        "Username sudah digunakan akun lain.",
    );
    await expect(dialog.getByLabel("Nama lengkap")).toHaveValue(
        "Ustaz Hasan Diperbarui",
    );
    await dialog.getByLabel("Username").fill(`hasan_${info.project.name}`);
    await dialog.getByLabel("Wali kelas", { exact: true }).check();
    await page.screenshot({
        path: `../artifacts/staff-edit-${info.project.name}.png`,
        fullPage: true,
    });
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(row).toContainText("Ustaz Hasan Diperbarui");
    await expect(row).toContainText(`hasan_${info.project.name}`);
    await expect(row).toContainText("Wali kelas");
    await row.getByRole("button", { name: "Ubah", exact: true }).click();
    await dialog.getByLabel("Nama lengkap").fill("Ustaz Hasan");
    await dialog.getByLabel("Username").fill("hasan");
    await dialog.getByLabel("Wali kelas", { exact: true }).uncheck();
    await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Tambah petugas" }).click();
    const createDialog = page.getByRole("dialog", { name: "Tambah petugas" });
    await expect(createDialog.getByLabel("Nama lengkap")).toHaveValue("");
    await expect(createDialog.getByLabel("Username")).toHaveValue("");
    await expect(
        createDialog.getByRole("button", { name: "Buat akun" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
});
