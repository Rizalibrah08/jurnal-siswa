import { test as base, expect } from "@playwright/test";

// Other journal tests focus on the form; the guide has its own interaction tests.
export const test = base.extend({
    page: async ({ page }, use) => {
        const guide = page.getByRole("dialog", {
            name: "Panduan pengisian jurnal",
        });
        await page.addLocatorHandler(guide, async () => {
            await guide
                .getByRole("button", { name: "Tutup panduan", exact: true })
                .click();
        });
        await use(page);
    },
});

export { expect };
export type { Page } from "@playwright/test";
