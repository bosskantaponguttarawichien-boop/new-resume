import { expect, test, type Page } from "@playwright/test";
import { chooseTheme, long, open, readStored, readTheme, sample, sendPin, store, storePhoto, storeTheme, TEST_PIN, unlock } from "./helpers";
import { letters, readPdf, screenPages } from "./pdf";

const THEMES = {
  timeline: "เส้นเวลา",
  classic: "คลาสสิก",
  block: "บล็อกสี",
  capsule: "แคปซูล",
  mono: "ขาวดำ",
  tiles: "โมเสก",
};


test.beforeEach(async ({ context }, info) => {
  storeTheme("plain");
  storePhoto(null);
  store(sample("th"));
  store(sample("en"));
  await unlock(context, `themes-${info.testId}`);
});

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 1024, height: 1366 }, hasTouch: true, isMobile: true });

  for (const lang of ["th", "en"] as const) {
    for (const size of ["normal", "long"]) {
      test(`${lang} ${size}: every theme shows everything, on screen and in the PDF`, async ({ page }) => {
        const resume = size === "long" ? long(sample(lang)) : sample(lang);
        if (size === "long") {
          resume.name = "SOMCHAIRAK TUAYANGNAMSAKUL";
          for (const section of resume.sections) {
            if (section.type === "labels") section.items.push(...section.items, ...section.items);
          }
        }
        store(resume);
        await open(page, lang);

        for (const [theme, name] of Object.entries(THEMES)) {
          await chooseTheme(page, name);
          await expect(page.locator(`.theme-${theme}[data-page]`).first()).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(150);

          const { missing, overflow, wide } = await page.evaluate(() => {
            const ids = (root: string) =>
              [...document.querySelectorAll(`${root} [data-block]`)].map((e) => e.getAttribute("data-block"));
            const paged = ids(".page-stack").sort();
            const all = [...document.querySelectorAll("[data-page]")];
            return {
              missing: ids(".all").sort().filter((id, i) => id !== paged[i]),
              overflow: all.flatMap((p) => {
                const bottom = p.getBoundingClientRect().bottom - parseFloat(getComputedStyle(p).paddingBottom);
                return [...p.querySelectorAll("[data-block]")]
                  .filter((e) => e.getBoundingClientRect().bottom > bottom + 1)
                  .map((e) => e.getAttribute("data-block"));
              }),
              wide: all.flatMap((p) =>
                [...p.querySelectorAll("h1, h2, h3, h4, p, li")]
                  .filter((e) => {
                    const range = document.createRange();
                    range.selectNodeContents(e);
                    return range.getBoundingClientRect().right > p.getBoundingClientRect().right - 20;
                  })
                  .map((e) => e.textContent),
              ),
            };
          });
          expect(missing, theme).toEqual([]);
          expect(overflow, theme).toEqual([]);
          expect(wide, theme).toEqual([]);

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

  test("a chosen theme is there again next time, also in the other language", async ({ page }) => {
    await open(page, "th");
    await chooseTheme(page, "ขาวดำ");
    // Leaving at once must not lose the choice.
    await page.getByRole("link", { name: "English" }).click();
    await expect(page.locator(".theme-mono[data-page]").first()).toContainText(sample("en").title);
    expect(readTheme()).toBe("mono");
    expect(readStored("th")).toEqual(sample("th"));

    await chooseTheme(page, "เรียบ");
    await expect.poll(readTheme).toBe("plain");
    await page.reload();
    await expect(page.locator("[data-page]").first()).toBeVisible();
    await expect(page.locator(".theme[data-page]")).toHaveCount(0);
  });

  test("says so when the theme could not be saved", async ({ page }) => {
    await open(page, "th");
    await page.route("**/api/settings", (route) => route.fulfill({ status: 502 }));
    await chooseTheme(page, "โมเสก");
    await expect(page.getByText("ยังบันทึกรูปแบบไม่ได้")).toBeVisible();
    await expect(page.locator(".theme-tiles[data-page]").first()).toBeVisible();
  });
});

test("the theme can only be saved with the PIN, and only a known one", async ({ context, request }) => {
  const save = (from: typeof request, theme: string) => from.put("/api/settings", { data: { theme } });
  expect((await save(request, "mono")).status()).toBe(401);
  expect(readTheme()).toBe("plain");
  expect(await sendPin(context, "theme-api", TEST_PIN)).toBe(204);
  expect((await save(context.request, "nothing")).status()).toBe(400);
  expect((await save(context.request, "mono")).status()).toBe(204);
  expect(readTheme()).toBe("mono");
});

test("opens in the plain theme when the stored one is unknown", async ({ page }) => {
  storeTheme("gone");
  await open(page, "th");
  await expect(page.getByRole("button", { name: "เลือกธีม: เรียบ" })).toBeVisible();
});

test("old links to the themes page still work", async ({ page }) => {
  await page.goto("/en/themes");
  await expect(page).toHaveURL(/\/en$/);
});

test.describe("on a computer", () => {
  const editor = (page: Page) => page.locator(".ProseMirror");

  for (const width of [1100, 1600]) {
    test(`edit on the themed A4 and retain the theme in the PDF, ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      storeTheme("timeline");
      const resume = sample("en");
      await page.goto("/en");
      const paper = page.locator(".theme[data-page]").first();
      await paper.getByText(resume.title, { exact: true }).click();
      const field = paper.getByRole("textbox", { name: "ตำแหน่งที่สมัคร" });
      await expect(field).toBeFocused();
      await field.fill("Updated headline");
      await field.press("Enter");
      await expect(paper).toContainText("Updated headline");
      await page.getByRole("button", { name: "เครื่องมือแก้ไข" }).click();
      await expect(paper).toBeVisible();
      await page.getByRole("button", { name: "แก้โครงสร้างข้อความ" }).click();
      await expect(editor(page)).toContainText("Updated headline");
      const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
      expect(pdf).toHaveLength(1);
      const text = letters(pdf[0].text).toLowerCase();
      expect(text).toContain("updatedheadline");
      expect(text).toContain("contact");
    });
  }

  test("page breaks in the editor are right after it was hidden", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    storeTheme("mono");
    store(long(sample("en")));
    await open(page, "en");
    await page.getByRole("button", { name: "เครื่องมือแก้ไข" }).click();
    await page.getByRole("button", { name: "เครื่องมือแก้ไข" }).click();
    await page.getByRole("button", { name: "แก้โครงสร้างข้อความ" }).click();
    const gaps = () =>
      page.evaluate(() => {
        const sheets = [...document.querySelectorAll(".sheets .page")].map((e) => e.getBoundingClientRect());
        return [...document.querySelectorAll(".ProseMirror .page-first")].map((e, i) => {
          const pad = parseFloat(getComputedStyle(document.querySelector(".sheets .page")!).paddingTop);
          const scale = sheets[0].width / document.querySelector<HTMLElement>(".sheets .page")!.offsetWidth;
          return Math.abs(Math.round(e.getBoundingClientRect().top - sheets[i + 1].top - pad * scale));
        });
      });
    await expect.poll(async () => (await gaps()).length).toBeGreaterThan(0);
    await expect.poll(async () => Math.max(...(await gaps()))).toBeLessThanOrEqual(1);
  });
});
