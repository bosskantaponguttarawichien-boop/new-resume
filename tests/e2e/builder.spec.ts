import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  CONTENT_DIR,
  chooseTheme,
  long,
  open,
  readStored,
  sample,
  store,
  storePhoto,
  storeTheme,
  unlock,
} from "./helpers";
import { letters, readPdf, screenPages } from "./pdf";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(async ({ context }, info) => {
  storeTheme("plain");
  storePhoto(null);
  await unlock(context, "builder-" + info.testId);
});

test("create on a phone, add work, preview, reopen and export", async ({ page }) => {
  rmSync(path.join(CONTENT_DIR, "resume-th.json"), { force: true });
  await page.goto("/th");
  await page.getByLabel("ชื่อและนามสกุล").fill("กานต์ ตัวอย่าง");
  await page.getByLabel("ตำแหน่งที่สมัคร").fill("Developer");
  await page.getByRole("button", { name: "+ เพิ่มงาน" }).click();
  await page.getByLabel("ตำแหน่งงาน").fill("Frontend Developer");
  await page.getByLabel("บริษัท").fill("Example Studio");
  await page.getByLabel("ช่วงเวลา").fill("2023 – 2026");
  await page.getByLabel("ผลงาน 1").fill("พัฒนาระบบรับออเดอร์");
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect(page.locator("[data-page]").first()).toContainText("Example Studio");
  await expect
    .poll(() => existsSync(path.join(CONTENT_DIR, "resume-th.json")) && readStored("th").name)
    .toBe("กานต์ ตัวอย่าง");
  await page.reload();
  await expect(page.getByLabel("บริษัท")).toHaveValue("Example Studio");
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect(page.locator("[data-page]").first()).toContainText("Frontend Developer");
  await page.locator("[data-page]").getByRole("heading", { name: "ประสบการณ์ทำงาน" }).click();
  await expect(page.getByLabel("บริษัท")).toHaveValue("Example Studio");
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(letters(pdf[0].text)).toContain(letters("พัฒนาระบบรับออเดอร์"));
});

test("document settings reflow the photo and type in preview and A4 export", async ({ page }) => {
  store(long(sample("en")));
  // A real cropped image from a canvas, in the same format as the dialog.
  const photo = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    return c.toDataURL("image/jpeg");
  });
  storePhoto(photo);
  await open(page, "en");
  await page.getByRole("button", { name: "ปรับรูปแบบ" }).click();
  const controls = page.getByRole("complementary", { name: "รูปแบบเอกสาร" });
  await controls.getByText("ปรับละเอียด").click();
  await controls.getByLabel("ฟอนต์").selectOption("serif");
  await controls.getByRole("combobox", { name: "ชื่อ", exact: true }).selectOption("28");
  await controls.getByRole("combobox", { name: "หัวข้อ", exact: true }).selectOption("18");
  await controls.getByRole("combobox", { name: "เนื้อหา", exact: true }).selectOption("13");
  await controls.getByLabel("ตำแหน่งรูป").selectOption("left");
  await controls.getByRole("slider").fill("40");
  await controls.getByRole("button", { name: "เสร็จแล้ว" }).click();
  const header = page.locator("[data-page] header").first();
  const picture = header.locator(".plain-photo");
  await expect(picture).toHaveCSS("float", "left");
  await expect(header.locator("h1")).toHaveCSS("font-size", "37.3333px");
  const start = (await header.boundingBox())!;
  const image = (await picture.boundingBox())!;
  expect(start.height).toBeGreaterThanOrEqual(image.height);
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect.poll(() => readStored("en").layout?.photoMm).toBe(40);
  await page.reload();
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect(picture).toHaveCSS("float", "left");
  const pages = await screenPages(page);
  expect(pages.length).toBeGreaterThan(1);
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf.map((p) => letters(p.text))).toEqual(pages.map(letters));
  await chooseTheme(page, "คลาสสิก");
  await expect(page.locator("[data-page] .profile-band.position-left")).toBeVisible();
  const photoWidth = await page
    .locator("[data-page] .profile-band .photo")
    .evaluate((e) => parseFloat(getComputedStyle(e).width));
  expect(photoWidth).toBeCloseTo((40 * 96) / 25.4, 1);
});

test("two devices starting the same language cannot replace the first draft", async ({ context }) => {
  rmSync(path.join(CONTENT_DIR, "resume-en.json"), { force: true });
  const writes = await Promise.all(
    ["First", "Second"].map((name) =>
      context.request.put("/api/resume/en", {
        data: { resume: { ...sample("en"), name }, etag: "new-draft" },
      }),
    ),
  );
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 409]);
  const conflict = await writes.find((r) => r.status() === 409)!.json();
  expect(conflict.current.resume).toEqual(readStored("en"));
});

test("tap a company on a later A4 page and return to the same reading position", async ({ page }) => {
  store(long(sample("en")));
  await open(page, "en");
  const company = page.locator('[data-page="2"] [data-form-field="บริษัท"]').first();
  await company.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const block = await company.evaluate((element) => element.closest<HTMLElement>("[data-block]")!.dataset.block);
  const scroll = await page.evaluate(() => window.scrollY);
  await company.click();
  const field = page.locator(`[data-form-block="${block}"]`).getByLabel("บริษัท", { exact: true });
  await expect(field).toBeFocused();
  await field.fill("Updated Studio");
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect(company).toHaveText("Updated Studio");
  await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), scroll)).toBeLessThan(6);
});

test("add another job and jump back to an existing job by name", async ({ page }) => {
  store(sample("en"));
  await page.goto("/en");
  await page.getByRole("button", { name: "+ เพิ่มงาน", exact: true }).click();
  const roles = page.getByLabel("ตำแหน่งงาน", { exact: true });
  await expect(roles).toHaveCount(3);
  await expect(roles.last()).toBeFocused();
  await roles.last().fill("Platform Engineer");
  await page.getByRole("navigation", { name: "เลือกงาน" }).getByRole("button", { name: "Web Developer" }).click();
  await expect(roles.nth(1)).toBeFocused();
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect(page.locator("[data-page]").getByText("Platform Engineer")).toBeVisible();
});

test.describe("desktop guided editor", () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
  test("type alongside the live A4 and select a field on the page", async ({ page }) => {
    store(sample("th"));
    await page.goto("/th");
    await page.getByLabel("ชื่อและนามสกุล").fill("กานต์ ตัวอย่าง");
    const name = page.locator("[data-page] h1").first();
    await expect(name).toBeVisible();
    await expect(name).toHaveText("กานต์ ตัวอย่าง");
    await page.locator("[data-page] .headline").first().click();
    await expect(page.getByLabel("ตำแหน่งที่สมัคร")).toBeFocused();
  });
});

test("mobile preview jumps to a page and saves spacing used by PDF", async ({ page }) => {
  storeTheme("capsule");
  store(long(sample("en")));
  await open(page, "en");
  const picker = page.getByRole("combobox", { name: "ไปที่หน้า" });
  await picker.selectOption("2");
  await expect(picker).toHaveValue("2");
  const secondPage = page.locator('[data-page="2"]');
  await expect(secondPage).toBeInViewport();
  const paper = page.locator("[data-page]").first();
  const lineHeight = () => paper.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  const normal = await lineHeight();
  await page.getByRole("button", { name: "ปรับรูปแบบ" }).click();
  const compact = page.getByRole("button", { name: "กะทัดรัด" });
  await compact.click();
  await expect(compact).toHaveAttribute("aria-pressed", "true");
  await expect.poll(lineHeight).toBeLessThan(normal);
  await page.getByRole("button", { name: "เสร็จแล้ว" }).click();
  await expect.poll(() => readStored("en").layout?.spacing).toBe("compact");
  const pages = await screenPages(page);
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf).toHaveLength(pages.length);
  await page.reload();
  await page.getByRole("button", { name: "ตัวอย่าง A4" }).click();
  await expect.poll(lineHeight).toBeLessThan(normal);
});
