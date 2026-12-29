import { expect, test } from "@playwright/test";
import { long, sample, store, unlock } from "./helpers";
import { letters, readPdf, screenPages } from "./pdf";

test.use({ viewport: { width: 1024, height: 1366 }, hasTouch: true, isMobile: true });

const THEMES = ["เส้นเวลา", "คลาสสิก", "บล็อกสี", "แคปซูล", "ขาวดำ", "โมเสก"];

test("the themes page shows nothing without the PIN", async ({ request }) => {
  store(sample("th"));
  const text = await (await request.get("/th/themes")).text();
  expect(text).not.toContain(sample("th").name);
});

for (const lang of ["th", "en"] as const) {
  for (const size of ["normal", "long"]) {
    test(`${lang} ${size}: every theme shows everything, on screen and in the PDF`, async ({
      context,
      page,
    }, info) => {
      const resume = size === "long" ? long(sample(lang)) : sample(lang);
      store(resume);
      await unlock(context, `themes-${info.testId}`);
      await page.goto(`/${lang}/themes`);

      for (const theme of THEMES) {
        await page.getByRole("button", { name: theme }).click();
        await expect(page.locator("[data-page]").first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(150);

        const { missing, overflow } = await page.evaluate(() => {
          const ids = (root: string) =>
            [...document.querySelectorAll(`${root} [data-block]`)].map((e) => e.getAttribute("data-block"));
          const paged = ids(".page-stack").sort();
          return {
            missing: ids(".all").sort().filter((id, i) => id !== paged[i]),
            overflow: [...document.querySelectorAll("[data-page]")].flatMap((p) => {
              const bottom = p.getBoundingClientRect().bottom - parseFloat(getComputedStyle(p).paddingBottom);
              return [...p.querySelectorAll("[data-block]")]
                .filter((e) => e.getBoundingClientRect().bottom > bottom + 1)
                .map((e) => e.getAttribute("data-block"));
            }),
          };
        });
        expect(missing, theme).toEqual([]);
        expect(overflow, theme).toEqual([]);

        const onScreen = await screenPages(page);
        const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
        expect(pdf, theme).toHaveLength(onScreen.length);
        // Styles add marks and capitals, and columns change the order. The letters stay.
        const sorted = (text: string) =>
          [...letters(text).toLowerCase()].filter((c) => !"|“".includes(c)).sort().join("");
        pdf.forEach((sheet, i) => expect(sorted(sheet.text), theme).toBe(sorted(onScreen[i])));
      }
    });
  }
}
