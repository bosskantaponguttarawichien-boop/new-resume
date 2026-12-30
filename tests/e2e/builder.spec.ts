import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  CONTENT_DIR,
  chooseTheme,
  long,
  open,
  readStored,
  readLayout,
  revealActions,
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

test("create profile directly on a blank A4 on a phone", async ({ page }) => {
  rmSync(path.join(CONTENT_DIR, "resume-th.json"), { force: true });
  await page.goto("/th");
  await page.locator("[data-page] h1").tap();
  const name = page.getByRole("textbox", { name: "ชื่อและนามสกุล" });
  await name.fill("กานต์ ตัวอย่าง");
  await name.press("Enter");
  await page.locator("[data-page] .headline").tap();
  const title = page.getByRole("textbox", { name: "ตำแหน่งที่สมัคร" });
  await title.fill("Developer");
  await title.press("Enter");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect.poll(() => existsSync(path.join(CONTENT_DIR, "resume-th.json")) && readStored("th").name)
    .toBe("กานต์ ตัวอย่าง");
  await page.reload();
  await expect(page.locator("[data-page]").first()).toContainText("Developer");
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(letters(pdf[0].text)).toContain(letters("กานต์ ตัวอย่าง"));
});

test("existing document settings remain applied in preview and PDF", async ({ page }) => {
  store({ ...long(sample("en")), layout: { font: "serif", namePt: 28, bodyPt: 13, photoPosition: "left", photoMm: 40 } });
  storePhoto(await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg")));
  await open(page, "en");
  const header = page.locator("[data-page] header").first();
  await expect(header.locator(".plain-photo")).toHaveCSS("float", "left");
  await expect(header.locator("h1")).toHaveCSS("font-size", "37.3333px");
  const pages = await screenPages(page);
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf.map((p) => letters(p.text))).toEqual(pages.map(letters));
  await chooseTheme(page, "คลาสสิก");
  await expect(page.locator("[data-page] .profile-band.position-left")).toBeVisible();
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
  const scroll = await page.evaluate(() => window.scrollY);
  await company.click();
  const field = company.getByRole("textbox", { name: "บริษัท", exact: true });
  await expect(field).toBeFocused();
  await field.fill("Updated Studio");
  await field.press("Enter");
  await expect(company).toHaveText("Updated Studio");
  await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), scroll)).toBeLessThan(6);
});

test("focus zoom fits different text widths and brings a side-column field into view", async ({ page }) => {
  storeTheme("mono");
  store(long(sample("en")));
  await open(page, "en");
  await expect(page.getByRole("button", { name: "แบบฟอร์ม" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ปรับรูปแบบ" })).toHaveCount(0);
  const picker = page.getByRole("combobox", { name: "ไปที่หน้า" });
  await picker.selectOption("2");
  await expect(picker).toHaveValue("2");
  await picker.selectOption("1");

  const scale = () => page.locator(".paper-frame").evaluate((el) => Number(el.style.getPropertyValue("--focus-scale")));
  const summary = page.locator("[data-page] .about").first();
  await summary.tap();
  await expect(page.getByRole("textbox", { name: "ข้อความบน A4" })).toBeFocused();
  const wide = await scale();
  expect(wide).toBeGreaterThan(0);
  await page.keyboard.press("Escape");

  const skill = page.locator('[data-page] .side [data-form-field="หมวด"]').first();
  await skill.tap();
  const editor = skill.getByRole("textbox", { name: "หมวด" });
  await expect(editor).toBeFocused();
  expect(await scale()).toBeGreaterThan(wide);
  const box = (await editor.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await editor.press("Escape");
  expect(await scale()).toBe(0);
});

test("add a section on a phone through the paper editor", async ({ page }) => {
  store(sample("en"));
  await open(page, "en");
  const toolbar = page.getByRole("region", { name: "เครื่องมือเรซูเม่" });
  await expect(toolbar.getByRole("button", { name: /^เลือกธีม:/ })).toBeVisible();
  await expect(toolbar.getByText("ธีม", { exact: true })).toHaveCount(0);
  await expect(toolbar.getByRole("button", { name: "แก้ข้อความ", exact: true })).toHaveCount(0);
  await expect(toolbar.getByRole("button", { name: "ใส่รูป" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "ดูตามธีม", exact: true })).toHaveCount(0);
  await chooseTheme(page, "โมเสก");
  await expect(toolbar.getByRole("button", { name: "เลือกธีม: โมเสก" })).toBeVisible();
  await toolbar.getByRole("button", { name: "เครื่องมือแก้ไข" }).click();
  await expect(page.locator(".theme-tiles[data-page]").first()).toBeVisible();
  await chooseTheme(page, "เส้นเวลา");
  await expect(page.locator(".theme-timeline[data-page]").first()).toBeVisible();
  await page.locator(".theme-timeline[data-page] h1").first().tap();
  const name = page.getByRole("textbox", { name: "ชื่อและนามสกุล" });
  await name.fill("Alex From Theme");
  await page.getByRole("button", { name: "เพิ่มหัวข้อ ข้อความ" }).click();
  await page.keyboard.type("Hobbies");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Reading");
  await expect(page.locator(".theme[data-page]").first()).toBeHidden();
  await toolbar.getByRole("button", { name: "เครื่องมือแก้ไข", exact: true }).click();
  await expect(toolbar.getByRole("button", { name: "เครื่องมือแก้ไข" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("[data-page]").getByText("Reading", { exact: true })).toBeVisible();
  await expect(page.locator(".theme-timeline[data-page] h1").first()).toContainText(/Alex From Theme/i);
});

test("edit a themed resume on A4, zoom, and export from the menu", async ({ page }) => {
  storeTheme("capsule");
  store(sample("en"));
  await page.goto("/en");
  const name = page.locator("[data-page] h1").first();
  await name.tap();
  const editor = name.getByRole("textbox", { name: "ชื่อและนามสกุล" });
  await expect(editor).toBeFocused();
  await editor.fill("Alex Updated");
  await editor.press("Enter");
  await expect(name).toHaveText("Alex Updated");
  await name.tap();
  await editor.fill("Discard this");
  await editor.press("Escape");
  await expect(name).toHaveText("Alex Updated");
  await page.getByRole("button", { name: "ขยาย" }).click();
  await expect(page.getByRole("button", { name: "ปรับให้พอดี" })).toHaveText("110%");
  await page.getByRole("button", { name: "ย่อ" }).click();
  await expect(page.getByRole("button", { name: "ปรับให้พอดี" })).toHaveText("100%");
  await expect(page.getByRole("button", { name: "ส่งออก PDF" })).toBeHidden();
  await page.evaluate(() => { window.print = () => document.body.setAttribute("data-printed", "true"); });
  await revealActions(page);
  await page.getByRole("button", { name: "ส่งออก PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "true");
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(letters(pdf[0].text).toLowerCase()).toContain("alexupdated");
});

test("resize the profile photo where its A4 preview is visible", async ({ page }) => {
  storeTheme("tiles");
  store(sample("en"));
  storePhoto(await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg")));
  await open(page, "en");
  await page.getByRole("button", { name: "เปลี่ยนรูป" }).click();
  await page.getByRole("button", { name: "ปรับขนาดบน A4" }).click();
  const panel = page.getByRole("region", { name: "ปรับขนาดรูปบน A4" });
  const photo = page.locator("[data-page] .photo").first();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(photo).toBeInViewport();
  const starting = (await photo.boundingBox())!.width;
  await panel.getByRole("slider", { name: /ขนาดรูป/ }).fill("42");
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(starting);
  await panel.getByLabel("ตำแหน่งรูป").selectOption("left");
  await expect(page.locator("[data-page] .profile-band.position-left")).toBeVisible();
  await expect(photo).toBeInViewport();
  await panel.getByRole("button", { name: "เสร็จแล้ว" }).click();
  await expect.poll(() => readLayout()?.photoMm).toBe(42);
});

test("edit document spacing and keep it in the themed A4 and PDF", async ({ page }) => {
  storeTheme("timeline");
  store(long(sample("en")));
  await open(page, "en");
  const tools = page.getByRole("button", { name: "เครื่องมือแก้ไข", exact: true });
  await tools.click();
  const spacing = page.getByRole("group", { name: "ระยะห่าง" });
  const normal = spacing.getByRole("button", { name: "ปกติ", exact: true });
  const editor = page.locator(".theme-timeline[data-page]").first();
  await expect(normal).toHaveAttribute("aria-pressed", "true");
  await expect(editor).toBeVisible();
  const lineHeight = () => editor.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  const baseline = await lineHeight();
  await spacing.getByRole("button", { name: "ชิด", exact: true }).click();
  await expect.poll(lineHeight).toBeLessThan(baseline);
  await spacing.getByRole("button", { name: "ห่าง", exact: true }).click();
  await expect.poll(lineHeight).toBeGreaterThan(baseline);
  await normal.click();
  await expect.poll(lineHeight).toBe(baseline);
  await spacing.getByRole("button", { name: "ห่าง", exact: true }).click();
  await tools.click();
  await expect.poll(() => readLayout()?.spacing).toBe("loose");
  await page.reload();
  const paper = page.locator(".theme[data-page]").first();
  await expect(paper).toHaveCSS("line-height", "21.888px");
  const pages = await screenPages(page);
  const pdf = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf).toHaveLength(pages.length);
});

test("round the photo into a circle and retain the shape in print", async ({ page }) => {
  storeTheme("mono");
  store(sample("en"));
  storePhoto(await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg")));
  await open(page, "en");
  await page.getByRole("button", { name: "เปลี่ยนรูป" }).click();
  await page.getByRole("button", { name: "ปรับขนาดบน A4" }).click();

  const panel = page.getByRole("region", { name: "ปรับขนาดรูปบน A4" });
  const roundness = panel.getByRole("slider", { name: "ความมนของรูป" });
  const photo = page.locator("[data-page] .photo").first();
  await expect(photo).toHaveCSS("border-radius", "0px");
  await roundness.fill("50");
  await expect(photo).toHaveCSS("border-radius", "25%");
  await panel.getByRole("button", { name: "ใช้ความมนตามธีม" }).click();
  await expect(photo).toHaveCSS("border-radius", "0px");
  await roundness.fill("100");
  await expect(photo).toHaveCSS("border-radius", "50%");
  const bounds = (await photo.boundingBox())!;
  expect(bounds.height).toBeCloseTo(bounds.width, 0);

  await panel.getByRole("button", { name: "เสร็จแล้ว" }).click();
  await expect.poll(() => readLayout()?.photoRoundness).toBe(100);
  await page.reload();
  await expect(photo).toHaveCSS("border-radius", "50%");
  await page.emulateMedia({ media: "print" });
  await expect(photo).toHaveCSS("border-radius", "50%");
  expect(await readPdf(await page.pdf({ preferCSSPageSize: true }))).not.toHaveLength(0);
});

test("share layout changes between Thai and English without overwriting either resume", async ({ page }) => {
  const thai = { ...sample("th"), layout: { photoMm: 24, spacing: "compact" as const } };
  const english = { ...sample("en"), layout: { photoMm: 30, spacing: "loose" as const } };
  store(thai);
  store(english);
  storePhoto(await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg")));
  await open(page, "th");
  const stage = page.locator(".document-stage");
  await expect(stage).toHaveAttribute("data-photo-size", "24");
  await page.getByRole("button", { name: "เปลี่ยนรูป" }).click();
  await page.getByRole("button", { name: "ปรับขนาดบน A4" }).click();
  await page.getByRole("slider", { name: /ขนาดรูป/ }).fill("36");
  await page.getByRole("slider", { name: "ความมนของรูป" }).fill("100");

  // Leave right away, before the debounced save.
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(stage).toHaveAttribute("data-photo-size", "36");
  await expect(page.locator("[data-page] .plain-photo").first()).toHaveCSS("border-radius", "50%");
  await page.getByRole("button", { name: "เครื่องมือแก้ไข", exact: true }).click();
  const spacing = page.getByRole("group", { name: "ระยะห่าง" });
  await expect(spacing.getByRole("button", { name: "ชิด", exact: true })).toHaveAttribute("aria-pressed", "true");
  await spacing.getByRole("button", { name: "ห่าง", exact: true }).click();
  await page.getByRole("link", { name: "ไทย" }).click();
  await expect(page).toHaveURL(/\/th$/);
  await expect(stage).toHaveAttribute("data-photo-size", "36");
  await page.getByRole("button", { name: "เครื่องมือแก้ไข", exact: true }).click();
  await expect(spacing.getByRole("button", { name: "ห่าง", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(readStored("th")).toEqual(thai);
  expect(readStored("en")).toEqual(english);
});
