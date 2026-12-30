import { expect, test, type Page } from "@playwright/test";
import { revealActions, long, open, sample, store, storeTheme, unlock } from "./helpers";

test.use({ serviceWorkers: "allow", viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ context }, info) => {
  storeTheme("plain");
  store(sample("th"));
  store(sample("en"));
  await unlock(context, `pwa-${info.testId}`);
});

const keptPages = (page: Page) =>
  page.evaluate(async () => {
    if (!(await caches.has("pages-v1"))) return [];
    const keys = await (await caches.open("pages-v1")).keys();
    return keys.map((request) => new URL(request.url).pathname).sort();
  });
const ALL = ["/en", "/th"];

test("the browser accepts it as an app, with icons", async ({ page, request }) => {
  await open(page, "th");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(href!)).json();
  // Android paints the bottom bar like the background and the top bar like the header.
  expect(manifest.theme_color).toBe("#eef2f7");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ffffff");
  for (const { src, sizes } of manifest.icons) {
    const png = await (await request.get(src)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  // Test windows are private ones, where nothing can be installed.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== "in-incognito")).toEqual([]);
});

test("opens every page offline after one visit", async ({ page, context }) => {
  await open(page, "th");
  await expect.poll(() => keptPages(page)).toEqual(ALL);
  await page.waitForTimeout(500);
  await context.setOffline(true);

  await page.goto("/th");
  await expect(page.locator(".ProseMirror")).toContainText(sample("th").name);
  await expect(page.getByText("ออฟไลน์อยู่")).toBeVisible();
  await page.goto("/en");
  await expect(page.locator(".ProseMirror")).toContainText(sample("en").name);
});

test("offline edits are kept and saved once back online", async ({ page, context }) => {
  await open(page, "en");
  await expect.poll(() => keptPages(page)).toEqual(ALL);
  const skills = page.locator(".ProseMirror").getByText("Skills");
  await skills.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" one");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.locator("[data-save-status]")).toHaveText("บันทึกแล้ว");
  await expect
    .poll(() => page.evaluate(async () => (await (await caches.match("/en"))!.text()).includes("Skills one")))
    .toBe(true);

  await context.setOffline(true);
  await page.goto("/en");
  await page.locator(".ProseMirror").getByText("Skills one").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" two");
  await page.reload();
  await expect(page.locator(".ProseMirror")).toContainText("Skills one two");
  await context.setOffline(false);
  await expect(page.locator("[data-save-status]")).toHaveText("บันทึกแล้ว");
  await page.reload();
  await expect(page.locator(".ProseMirror")).toContainText("Skills one two");
});

test("locking removes the resume from the device", async ({ page, context }) => {
  await open(page, "th");
  await expect.poll(() => keptPages(page)).toEqual(ALL);
  await revealActions(page);
  await page.getByRole("button", { name: "ล็อก", exact: true }).click();
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  await expect.poll(() => keptPages(page)).toEqual([]);
  await context.setOffline(true);
  await page.goto("/th");
  await expect(page.getByText("ไม่ได้เชื่อมต่ออินเทอร์เน็ต")).toBeVisible();
});

test("a session that ended also removes the resume from the device", async ({ page, context }) => {
  await open(page, "th");
  await expect.poll(() => keptPages(page)).toEqual(ALL);
  await context.clearCookies();
  await page.reload();
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  await expect.poll(() => keptPages(page)).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test("the buttons fit on one line", async ({ page }) => {
    await open(page, "en");
    const middle = async (name: string) => {
      const box = (await page.getByRole("banner").getByRole(name === "English" || name === "ไทย" ? "link" : "button", { name, exact: true }).boundingBox())!;
      return Math.round(box.y + box.height / 2);
    };
    await expect(page.getByRole("status")).toHaveText(/หน้า$/);
    expect(await middle("ไทย")).toBe(await middle("English"));
    expect(await middle("เมนูเพิ่มเติม")).toBe(await middle("English"));
    await page.screenshot({ path: test.info().outputPath("phone.png") });
  });

  test("nothing is hidden when the page is drawn behind the bars of the phone", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    const bars = { top: 40, bottom: 24 };
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: bars });
    const edges = (selector: string) =>
      page.locator(selector).evaluate((e) => {
        const { top, bottom } = e.getBoundingClientRect();
        return { top, bottom: innerHeight - bottom };
      });

    store(long(sample("th")));
    for (const theme of ["plain", "block"]) {
      storeTheme(theme);
      await open(page, "th");
      await expect(page.getByRole("status")).toHaveText(/^\d+ หน้า$/);
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      expect((await edges("header.safe-header")).top).toBe(0);
      const button = (await page.getByRole("button", { name: "ส่งออก PDF" }).boundingBox())!;
      expect(740 - button.y - button.height).toBeGreaterThanOrEqual(bars.bottom);
      expect((await edges(".page-stack")).bottom).toBeGreaterThanOrEqual(740 - button.y);
      expect((await edges(".page-stack")).bottom).toBeGreaterThanOrEqual(bars.bottom);
    }

    await context.clearCookies();
    await page.goto("/th");
    const zero = (await page.getByRole("button", { name: "0", exact: true }).boundingBox())!;
    expect(740 - zero.y - zero.height).toBeGreaterThanOrEqual(bars.bottom);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  });
});
