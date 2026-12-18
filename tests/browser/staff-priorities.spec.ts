import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

function fixture(mode: "queue" | "attention") {
    const output = execFileSync(
        "php",
        [
            "-r",
            `
        require "tests/browser/check-database.php";
        $student = App\\Models\\Student::where("name", "Ali Zulfikar")->firstOrFail();
        $journals = App\\Models\\Journal::where("student_id", $student->id)->orderBy("date")->get();
        foreach ($journals as $journal) {
            $journal->update(["status" => "reviewed", "version" => 0]);
        }
        $past = $journals->filter(fn ($journal) => $journal->date->lt(today()))->values();
        if ($past->count() < 2) { throw new RuntimeException("Fixture needs two prior days"); }
        if ("${mode}" === "queue") {
            foreach ([$past[0], $past[1]] as $index => $journal) {
                $journal->update([
                    "status" => "pending", "submitted_at" => now()->subHours($index === 0 ? 1 : 3),
                    "answers" => $journal->activities()->mapWithKeys(fn ($activity) => [$activity->id => false])->all(),
                    "testimony" => "Catatan wali untuk pengujian.", "suggestion" => "Tetap didampingi.",
                ]);
            }
        } else {
            $past[0]->update(["status" => "draft"]);
            $past[1]->update(["status" => "correction"]);
            $journals->last()->update(["status" => "draft"]);
        }
        $musyrif = App\\Models\\User::where("username", "ridwan")->firstOrFail();
        $queueCount = app(App\\Services\\JournalService::class)->visible($musyrif, "musyrif")->where("status", "pending")->count();
        echo json_encode(["first" => $past[0]->id, "second" => $past[1]->id, "today" => today()->toDateString(), "queue_count" => $queueCount]);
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
    );
    return JSON.parse(output) as {
        first: number;
        second: number;
        today: string;
        queue_count: number;
    };
}

async function login(page: Page, username: string) {
    await page.goto("/masuk/petugas");
    await page.getByLabel("Username").fill(username);
    await page
        .getByLabel("Password", { exact: true })
        .fill("PetugasSantri!2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL("**/beranda");
    await page.goto("/laporan");
}

test("musyrif meninjau antrean terlama dan laporan keluar dari antrean", async ({
    page,
}, info) => {
    const data = fixture("queue");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await login(page, "ridwan");
    await page
        .getByRole("tab", {
            name: `Perlu ditinjau (${data.queue_count})`,
            exact: true,
        })
        .click();
    await expect(page).toHaveURL(/queue=review/);
    await expect(
        page.getByRole("heading", { name: "Antrean tinjauan" }),
    ).toBeVisible();
    const reviewLinks = page.getByRole("link", { name: /^Tinjau laporan/ });
    await expect(reviewLinks).toHaveCount(data.queue_count);
    await expect(reviewLinks.first()).toHaveAttribute(
        "href",
        `/laporan/${data.second}`,
    );
    await page.reload();
    await expect(
        page.getByRole("tab", { name: `Perlu ditinjau (${data.queue_count})` }),
    ).toHaveAttribute("aria-selected", "true");
    await page.screenshot({
        path: info.outputPath("review-queue.png"),
        fullPage: true,
    });
    await reviewLinks.first().click();
    await page.getByLabel("Keputusan").selectOption("reviewed");
    await page.getByRole("button", { name: "Simpan tinjauan" }).click();
    await expect(page.getByText("Hasil tinjauan tersimpan.")).toBeVisible();
    await page.goto("/laporan?queue=review");
    await expect(
        page.getByRole("tab", {
            name: `Perlu ditinjau (${data.queue_count - 1})`,
        }),
    ).toBeVisible();
    await expect(reviewLinks).toHaveCount(data.queue_count - 1);
    await page.getByLabel("Filter status").selectOption("draft");
    await expect(page).not.toHaveURL(/queue=/);
    await expect(
        page.getByRole("heading", { name: "Hasil pengisian harian" }),
    ).toBeVisible();
    await page
        .getByRole("tab", { name: `Perlu ditinjau (${data.queue_count - 1})` })
        .click();
    await expect(
        page.getByRole("tab", {
            name: `Perlu ditinjau (${data.queue_count - 1})`,
        }),
    ).toHaveAttribute("aria-selected", "true");
    await page.getByLabel("Filter tanggal").fill("2000-01-01");
    await expect(
        page.getByRole("heading", { name: "Tidak ada laporan perlu ditinjau" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
});

test("guru melihat perhatian hari sebelumnya dan membuka rincian tanpa hak tinjau", async ({
    page,
}, info) => {
    const data = fixture("attention");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await login(page, "nuraini");
    await expect(
        page.getByRole("tab", { name: /^Perlu ditinjau/ }),
    ).toHaveCount(0);
    await page.getByRole("tab", { name: /^Perlu perhatian/ }).click();
    const section = page.getByRole("region", {
        name: "Siswa perlu perhatian",
        exact: true,
    });
    const student = section
        .getByRole("listitem")
        .filter({
            has: page.getByRole("heading", {
                name: "Ali Zulfikar",
                exact: true,
            }),
        });
    await expect(
        student.getByText("2 hari perlu perhatian", { exact: true }),
    ).toBeVisible();
    await expect(
        student.getByText("1 hari belum dikirim", { exact: true }),
    ).toBeVisible();
    await expect(
        student.getByText("1 hari perlu koreksi", { exact: true }),
    ).toBeVisible();
    await expect(student.getByRole("link")).toHaveAttribute(
        "href",
        `/laporan/${data.first}`,
    );
    await page.screenshot({
        path: info.outputPath("student-attention.png"),
        fullPage: true,
    });
    if (info.project.name === "mobile") {
        await page.setViewportSize({ width: 320, height: 800 });
        await expect(student.getByRole("link")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBe(true);
    }
    await page.getByLabel("Filter tanggal").fill(data.today);
    await expect(
        section.getByRole("heading", {
            name: "Tidak ada siswa perlu perhatian",
        }),
    ).toBeVisible();
    await page
        .getByRole("button", { name: "Hapus filter", exact: true })
        .click();
    await student.getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/laporan/${data.first}$`));
    await expect(page.getByLabel("Keputusan")).toHaveCount(0);
    expect(errors).toEqual([]);
});
