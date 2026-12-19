import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";

function pendingReport() {
    return JSON.parse(
        execFileSync(
            "php",
            [
                "-r",
                String.raw`
        require "tests/browser/check-database.php";
        $journal = App\Models\Journal::whereHas("student", fn ($q) => $q->where("name", "Ahmad Fauzan"))->whereDate("date", today())->firstOrFail();
        $journal->update([
            "status" => "pending", "submitted_at" => now(), "reviewer_id" => null,
            "reviewed_at" => null, "correction_note" => null,
            "answers" => $journal->activities()->mapWithKeys(fn ($a) => [$a->id => false])->all(),
            "testimony" => "Catatan wali untuk pengujian.", "suggestion" => "Tetap didampingi.",
        ]);
        $other = App\Models\Journal::whereHas("student", fn ($q) => $q->where("name", "Yusuf Ramadhan"))->whereDate("date", today())->firstOrFail();
        echo json_encode(["id" => $journal->id, "other" => $other->id]);
    `,
            ],
            {
                encoding: "utf8",
                env: {
                    ...process.env,
                    APP_ENV: "testing",
                    DB_DATABASE: "jurnal_santri_browser_test",
                    PHP_INI_SCAN_DIR: resolve("tools/php-conf"),
                },
            },
        ),
    ) as { id: number; other: number };
}

for (const username of ["admin", "nuraini"]) {
    for (const decision of ["reviewed", "correction"]) {
        test(`${username} dapat memberi tinjauan ${decision}`, async ({
            page,
        }, info) => {
            const report = pendingReport();
            const errors: string[] = [];
            page.on("pageerror", (error) => errors.push(error.message));
            await page.goto("/masuk/petugas");
            await page.getByLabel("Username").fill(username);
            await page
                .getByLabel("Password", { exact: true })
                .fill(
                    username === "admin"
                        ? "AdminSantri!2026"
                        : "PetugasSantri!2026",
                );
            await page
                .getByRole("button", { name: "Masuk", exact: true })
                .click();
            await page.waitForURL("**/beranda");
            await page.goto(`/laporan/${report.id}`);
            const heading = page.getByRole("heading", {
                name: "Tinjauan laporan",
                exact: true,
            });
            await expect(heading).toBeVisible();
            await page.getByLabel("Keputusan").selectOption(decision);
            if (decision === "correction") {
                await page
                    .getByLabel("Catatan koreksi")
                    .fill("Mohon perjelas kegiatan Ananda hari ini.");
            }
            await page.screenshot({
                path: `../artifacts/staff-review-${username}-${decision}-${info.project.name}.png`,
                fullPage: true,
            });
            await page
                .getByRole("button", { name: "Simpan tinjauan", exact: true })
                .click();
            await expect(
                page.getByText("Hasil tinjauan tersimpan.", { exact: true }),
            ).toBeVisible();
            await expect(heading).toHaveCount(0);
            await expect(
                page.locator(".badge").filter({
                    hasText:
                        decision === "reviewed"
                            ? "Sudah ditinjau"
                            : "Perlu koreksi",
                }),
            ).toBeVisible();
            if (decision === "correction") {
                await expect(
                    page.getByText("Catatan tinjauan", { exact: true }),
                ).toBeVisible();
                await expect(
                    page.getByText("Mohon perjelas kegiatan Ananda hari ini.", {
                        exact: true,
                    }),
                ).toBeVisible();
            }
            if (username === "nuraini") {
                await expect(
                    page.getByRole("heading", {
                        name: "Buka kembali jurnal",
                        exact: true,
                    }),
                ).toHaveCount(0);
                const response = await page.goto(`/laporan/${report.other}`);
                expect(response?.status()).toBe(403);
            }
            expect(errors).toEqual([]);
        });
    }
}
