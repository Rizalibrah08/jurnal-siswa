import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";

function fixture(action: "prepare" | "approve") {
    return JSON.parse(
        execFileSync(
            "php",
            [
                "-r",
                String.raw`
        require "tests/browser/check-database.php";
        $journal = App\Models\Journal::whereHas("student", fn ($q) => $q->where("name", "Ahmad Fauzan"))
            ->whereDate("date", today())->firstOrFail();
        if ("${action}" === "prepare") {
            $journal->update([
                "status" => "pending", "submitted_at" => now()->subHours(2),
                "reopened_until" => now()->subMinute(), "reviewer_id" => null, "reviewed_at" => null, "auto_reviewed_at" => null,
                "correction_note" => null, "testimony" => "Catatan wali untuk pengujian.", "suggestion" => "Tetap didampingi.",
                "answers" => $journal->activities()->mapWithKeys(fn ($a) => [$a->id => false])->all(),
            ]);
        } else {
            Illuminate\Support\Facades\Artisan::call("jurnal:setujui-otomatis");
        }
        echo json_encode(["id" => $journal->id]);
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
    ) as { id: number };
}

test("persetujuan otomatis ditandai sebagai sistem dan keluar dari antrean", async ({
    page,
}, info) => {
    const report = fixture("prepare");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password", { exact: true }).fill("AdminSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL("**/beranda");
    await page.goto("/laporan?queue=review");
    const reportLink = page
        .getByRole("link", { name: /^Tinjau laporan/ })
        .and(page.locator(`[href="/laporan/${report.id}"]`));
    await expect(reportLink).toHaveCount(1);
    fixture("approve");
    await page.reload();
    await expect(reportLink).toHaveCount(0);
    await page.goto(`/laporan/${report.id}`);
    await expect(
        page.locator(".badge").filter({ hasText: "Disetujui otomatis" }),
    ).toBeVisible();
    await expect(
        page.getByText("Disetujui otomatis oleh sistem", { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Simpan tinjauan", exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
        path: `../artifacts/auto-review-${info.project.name}.png`,
        fullPage: true,
    });
    expect(errors).toEqual([]);
});
