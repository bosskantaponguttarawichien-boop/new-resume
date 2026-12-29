import { expect, test } from "@playwright/test";
import { long, open, sample, store, storeTheme, unlock } from "./helpers";
import { letters, readPdf, screenPages } from "./pdf";

// A tablet: it shows the pages themselves. The editor has its own tests.
test.use({ viewport: { width: 1024, height: 1366 }, hasTouch: true, isMobile: true });

// Each test uses its own address, so unlocking never runs into the attempt limit.
test.beforeEach(async ({ context }, info) => {
  storeTheme("plain");
  await unlock(context, `pdf-${info.testId}`);
});

for (const lang of ["th", "en"] as const) {
  for (const size of ["normal", "long"]) {
    const resume = size === "long" ? long(sample(lang)) : sample(lang);

    test(`${lang} ${size}: the PDF matches the screen`, async ({ page }, info) => {
      store(resume);
      await open(page, lang);
      const onScreen = await screenPages(page);
      if (size === "long") expect(onScreen.length).toBeGreaterThan(1);

      const path = info.outputPath(`${lang}.pdf`);
      const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true, path }));

      expect(pdf).toHaveLength(onScreen.length);
      pdf.forEach((pdfPage, i) => {
        expect(pdfPage.width).toBeCloseTo(595, -1);
        expect(pdfPage.height).toBeCloseTo(842, -1);
        expect(letters(pdfPage.text)).toBe(letters(onScreen[i]));
      });
    });

    test(`${lang} ${size}: nothing is lost, cut off or left hanging`, async ({ page }) => {
      store(resume);
      await open(page, lang);
      const result = await page.evaluate(() => {
        const ids = (root: string) =>
          [...document.querySelectorAll(`${root} [data-block]`)].map((e) => e.getAttribute("data-block"));
        return {
          source: ids(".measure"),
          paged: ids(".page-stack"),
          pages: [...document.querySelectorAll(".page")].map((p) => {
            const last = [...p.querySelectorAll("[data-block]")].at(-1)!;
            const pad = parseFloat(getComputedStyle(p).paddingBottom);
            return {
              overflow: p.scrollHeight - p.clientHeight,
              spare: p.getBoundingClientRect().bottom - pad - last.getBoundingClientRect().bottom,
              lastTag: last.tagName,
            };
          }),
        };
      });
      expect(result.paged).toEqual(result.source);
      for (const p of result.pages) {
        expect(p.overflow).toBe(0);
        expect(p.spare).toBeGreaterThan(-0.5);
        expect(p.lastTag).not.toMatch(/^H/);
      }
    });
  }
}

test("a phone-sized screen fits the paper and keeps the same pages", async ({ page }) => {
  store(long(sample("th")));
  await open(page, "th");
  const tablet = await screenPages(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "th");
  expect(await screenPages(page)).toEqual(tablet);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);
});
