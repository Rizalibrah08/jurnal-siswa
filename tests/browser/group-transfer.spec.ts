import { test, expect } from "@playwright/test";

test("admin menghapus kelompok kosong dan memindahkan sebagian atau seluruh santri", async ({
    page,
}, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/beranda$/);
    await page.goto("/admin/kelompok");

    for (const kind of ["class", "halaqah"] as const) {
        const label = kind === "class" ? "Kelas" : "Halaqoh";
        const sourceName = kind === "class" ? "Kelas 8A" : "Al Fatih";
        const targetName = `Salah Input ${label} ${info.project.name}`;
        await page
            .getByRole("button", { name: "Tambah kelompok", exact: true })
            .click();
        const createDialog = page.getByRole("dialog", {
            name: "Tambah kelas / halaqoh",
            exact: true,
        });
        await createDialog.getByLabel("Jenis kelompok").selectOption(kind);
        await createDialog.getByLabel("Nama kelompok").fill(targetName);
        await createDialog
            .getByRole("button", { name: "Simpan kelompok", exact: true })
            .click();
        await expect(createDialog).toHaveCount(0);

        const source = page.getByRole("region", {
            name: `${label} ${sourceName}`,
            exact: true,
        });
        const target = page.getByRole("region", {
            name: `${label} ${targetName}`,
            exact: true,
        });
        await source
            .getByRole("button", { name: `Hapus ${sourceName}`, exact: true })
            .click();
        const deleteSource = page.getByRole("dialog", {
            name: `Hapus ${label.toLowerCase()}`,
            exact: true,
        });
        await expect(
            deleteSource.getByRole("button", {
                name: "Hapus kelompok",
                exact: true,
            }),
        ).toBeDisabled();
        await deleteSource
            .getByRole("button", { name: "Batal", exact: true })
            .click();

        await source
            .getByRole("button", {
                name: `Pindahkan santri dari ${sourceName}`,
                exact: true,
            })
            .click();
        const moveSource = page.getByRole("dialog", {
            name: `Pindahkan santri dari ${sourceName}`,
            exact: true,
        });
        await moveSource
            .getByLabel(`${label} tujuan`, { exact: true })
            .selectOption({ label: targetName });
        await moveSource
            .getByLabel("Pilih semua santri", { exact: true })
            .uncheck();
        await moveSource.getByLabel("Ahmad Fauzan", { exact: true }).check();
        await page.screenshot({
            path: `../artifacts/group-transfer-${kind}-${info.project.name}.png`,
            fullPage: true,
        });
        await moveSource
            .getByRole("button", { name: "Pindahkan 1 santri", exact: true })
            .click();
        await expect(moveSource).toHaveCount(0);
        await expect(source).toContainText("5 santri");
        await expect(target).toContainText("1 santri");

        await source
            .getByRole("button", {
                name: `Pindahkan santri dari ${sourceName}`,
                exact: true,
            })
            .click();
        await moveSource
            .getByLabel(`${label} tujuan`, { exact: true })
            .selectOption({ label: targetName });
        await moveSource
            .getByRole("button", { name: "Pindahkan 5 santri", exact: true })
            .click();
        await expect(moveSource).toHaveCount(0);
        await expect(source).toContainText("0 santri");
        await source
            .getByRole("button", { name: `Hapus ${sourceName}`, exact: true })
            .click();
        await deleteSource
            .getByRole("button", { name: "Hapus kelompok", exact: true })
            .click();
        await expect(deleteSource.getByRole("alert")).toContainText("riwayat");
        await deleteSource
            .getByRole("button", { name: "Batal", exact: true })
            .click();

        await target
            .getByRole("button", {
                name: `Pindahkan santri dari ${targetName}`,
                exact: true,
            })
            .click();
        const moveTarget = page.getByRole("dialog", {
            name: `Pindahkan santri dari ${targetName}`,
            exact: true,
        });
        await moveTarget
            .getByLabel(`${label} tujuan`, { exact: true })
            .selectOption({ label: sourceName });
        await moveTarget
            .getByRole("button", { name: "Pindahkan 6 santri", exact: true })
            .click();
        await expect(moveTarget).toHaveCount(0);
        await expect(source).toContainText("6 santri");
        await target
            .getByRole("button", { name: `Hapus ${targetName}`, exact: true })
            .click();
        const deleteTarget = page.getByRole("dialog", {
            name: `Hapus ${label.toLowerCase()}`,
            exact: true,
        });
        await deleteTarget
            .getByRole("button", { name: "Hapus kelompok", exact: true })
            .click();
        await expect(deleteTarget).toHaveCount(0);
        await expect(target).toHaveCount(0);
        await page.reload();
        await expect(target).toHaveCount(0);
    }
    expect(errors).toEqual([]);
});
