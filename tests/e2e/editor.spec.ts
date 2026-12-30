import { expect, test, type Page } from "@playwright/test";
import { revealActions, long, open, readStored, sample, store, storeTheme, unlock } from "./helpers";
import type { Lang, Resume } from "../../src/lib/resume";

test.use({ viewport: { width: 1440, height: 1000 } });

test.beforeEach(async ({ context }, info) => {
  storeTheme("plain");
  store(sample("th"));
  store(sample("en"));
  await unlock(context, `editor-${info.testId}`);
});

const editor = (page: Page) => page.locator(".ProseMirror");
const saveStatus = (page: Page) => page.locator("[data-save-status]");

async function edit(page: Page, lang: Lang, resume?: Resume) {
  if (resume) store(resume);
  await open(page, lang);
  await expect(editor(page)).toBeVisible();
}

async function save(page: Page) {
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(saveStatus(page)).toHaveText("บันทึกแล้ว");
}

/** Where every line of text is, relative to its page, as the editor and the paper show it. */
async function linePositions(page: Page, root: string) {
  return page.evaluate((root) => {
    const sheets = [...document.querySelectorAll(root === "editor" ? ".sheets .page" : "[data-page]")];
    const text = document.querySelector(".ProseMirror")!;
    const tops = sheets.map((s) => s.getBoundingClientRect().top);
    const lines = (within: Element, top: (y: number) => string) =>
      [...within.querySelectorAll("h1, h2, h3, h4, p, li")].map((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const bottom = Math.max(...rects.map((r) => r.bottom));
        return `${e.textContent}|${top(bottom)}`;
      });
    const place = (y: number) => {
      const n = tops.findLastIndex((t) => t <= y);
      return `${n + 1}:${Math.round(y - tops[n])}`;
    };
    return root === "editor" ? lines(text, place) : sheets.flatMap((s) => lines(s, place));
  }, root);
}

for (const lang of ["th", "en"] as const) {
  test(`${lang}: the editor shows the same pages and lines as the paper`, async ({ page }) => {
    await edit(page, lang, long(sample(lang)));
    const inEditor = await linePositions(page, "editor");
    // Shows the paper too, which normally only appears in print.
    await page.addStyleTag({ content: "@media screen { .print-only { display: block !important } }" });
    const onPaper = await linePositions(page, "paper");
    expect(inEditor.length).toBeGreaterThan(40);
    // A pixel of rounding is fine; another line or page is not.
    const split = (line: string) => /^([^]*)\|(\d+):(\d+)$/.exec(line)!.slice(1);
    inEditor.forEach((line, i) => {
      const [text, sheet, y] = split(line);
      const [paperText, paperSheet, paperY] = split(onPaper[i]);
      expect([text, sheet]).toEqual([paperText, paperSheet]);
      expect(Math.abs(Number(y) - Number(paperY)), text).toBeLessThanOrEqual(2);
    });
  });
}

test("typing is saved and is there after a reload", async ({ page }) => {
  await edit(page, "th");
  await page.getByText("แก้ปัญหาการชำระเงินซ้ำ").first().click();
  await editor(page).press("End");
  await page.keyboard.type(" ที่นี่ซ้ำ");
  await expect(saveStatus(page)).toHaveText("ยังไม่ได้บันทึก");
  await save(page);
  expect(JSON.stringify(readStored("th"))).toContain("40% ที่นี่ซ้ำ");
  await page.reload();
  await expect(editor(page)).toContainText("40% ที่นี่ซ้ำ");
});

test("the cursor stays in the text when it moves to the next page", async ({ page }) => {
  await edit(page, "en", long(sample("en")));
  const pageOf = () =>
    page.evaluate(() => {
      const y = getSelection()!.getRangeAt(0).getClientRects()[0]?.top
        ?? (getSelection()!.anchorNode as Element).getBoundingClientRect().top;
      const tops = [...document.querySelectorAll(".sheets .page")].map((p) => p.getBoundingClientRect().top);
      return tops.findLastIndex((t) => t <= y) + 1;
    });
  const bullet = page.locator(".ProseMirror li", { hasText: "Worked with designers" }).first();
  await bullet.click();
  await editor(page).press("End");
  const before = await pageOf();
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(`n${i}`);
  }
  await page.waitForTimeout(100);
  expect(await pageOf()).toBe(before + 1);
  await page.keyboard.type("!");
  await expect(page.locator(".ProseMirror li", { hasText: "n44!" })).toHaveCount(1);

  for (let i = 0; i < 60; i++) await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".ProseMirror li", { hasText: /^n\d/ })).toHaveCount(0);
});

test("bold and links work, and end up in the PDF", async ({ page }) => {
  await edit(page, "en");
  const tools = page.locator(".editor-tools details");
  if ((await tools.getAttribute("open")) === null) await tools.locator("summary").click();
  await page.getByText("Reduced home screen").first().dblclick({ position: { x: 20, y: 5 } });
  await page.keyboard.press("ControlOrMeta+b");
  await expect(page.locator(".ProseMirror li strong", { hasText: "Reduced" })).toBeVisible();

  await page.getByRole("button", { name: "ลิงก์", exact: true }).click();
  await page.getByLabel("ที่อยู่ลิงก์").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "ใส่ลิงก์" }).click();
  await expect(page.getByText("ที่อยู่ลิงก์ไม่ถูกต้อง")).toBeVisible();
  await page.getByLabel("ที่อยู่ลิงก์").fill("example.com/app");
  await page.getByRole("button", { name: "ใส่ลิงก์" }).click();
  await save(page);
  expect(JSON.stringify(readStored("en"))).toContain(
    '{"text":"Reduced","bold":true,"href":"https://example.com/app"}',
  );
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.toString("latin1")).toContain("https://example.com/app");
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

test("pasting from Word keeps bold and links only", async ({ page }) => {
  await edit(page, "en");
  await page.getByText("Fixed duplicate payments").first().click();
  await editor(page).press("End");
  await page.keyboard.press("Enter");
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "·\tFirst item\r\n·\tSecond item\r\n");
    data.setData(
      "text/html",
      `<html><head><style>p{color:red}</style></head><body><!--StartFragment-->
      <p class=MsoListParagraph style='mso-list:l0 level1'><![if !supportLists]><span
      style='font-family:Symbol'><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp; </span></span></span><![endif]><b
      style='color:red'>First</b>
      item<o:p></o:p></p>
      <p class=MsoListParagraph><span style='mso-list:Ignore'>·&nbsp;</span><a href="https://example.com/x"
      style="font-size:30pt">Second</a> <a href="javascript:alert(1)">item</a></p><!--EndFragment--></body></html>`,
    );
    document.activeElement!.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await save(page);
  const stored = JSON.stringify(readStored("en"));
  expect(stored).toContain(
    '[{"text":"First","bold":true},{"text":" item"}],[{"text":"Second","href":"https://example.com/x"},{"text":" item"}]',
  );
});

test("sections can be hidden, moved, added and put on a new page", async ({ page }) => {
  await edit(page, "en");
  const tools = page.locator(".editor-tools details");
  if ((await tools.getAttribute("open")) === null) await tools.locator("summary").click();
  await page.getByRole("button", { name: "ซ่อน Summary" }).click();
  await expect(editor(page).getByRole("heading", { name: "Summary" })).toBeHidden();

  await page.getByRole("button", { name: "Education", exact: true }).click();
  await page.getByRole("button", { name: "เลื่อนหัวข้อขึ้น" }).click();
  await page.getByRole("button", { name: "ขึ้นหน้าใหม่" }).click();
  await expect(page.getByRole("status")).toHaveText("2 หน้า");

  await page.getByRole("button", { name: "เพิ่มหัวข้อ ข้อความ" }).click();
  await page.keyboard.type("Hobbies");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Reading");
  await save(page);

  const { sections } = readStored("en");
  expect(sections.map((s) => s.heading)).toEqual([
    "Summary", "Skills", "Education", "Hobbies", "Work Experience",
  ]);
  expect(sections[0].hidden).toBe(true);
  expect(sections[2].startOnNewPage).toBe(true);
  expect(sections[3]).toMatchObject({ type: "text", text: "Reading" });
});

test("jobs, projects and bullets can be added and deleted", async ({ page }) => {
  await edit(page, "en");
  const tools = page.locator(".editor-tools details");
  if ((await tools.getAttribute("open")) === null) await tools.locator("summary").click();
  await page.getByText("Web Developer").first().click();
  await page.getByRole("button", { name: "+ งาน" }).click();
  await page.keyboard.type("Tester");
  await page.keyboard.press("Enter");
  await page.keyboard.type("New Co");
  await page.keyboard.press("Enter");
  await page.keyboard.type("2018");
  await page.getByRole("button", { name: "+ โปรเจกต์" }).click();
  await page.keyboard.type("Project X");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Did things");
  await page.getByText("Web Developer").first().click();
  await page.getByRole("button", { name: "ลบงาน" }).click();
  await save(page);
  const section = readStored("en").sections.find((s) => s.type === "experience")!;
  expect(section.type === "experience" && section.jobs.map((j) => j.role)).toEqual([
    "Senior Software Engineer", "Tester",
  ]);
  expect(section.type === "experience" && section.jobs[1]).toMatchObject({
    company: "New Co",
    details: ["2018"],
    projects: [{ name: "Project X", bullets: ["Did things"] }],
  });
});

test("selecting everything and typing keeps the structure", async ({ page }) => {
  await edit(page, "en");
  await editor(page).getByRole("heading", { name: "Skills", exact: true }).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Z");
  await save(page);
  expect(readStored("en")).toMatchObject({ name: "Z", title: "" });
  expect(readStored("en").sections).toHaveLength(4);
  await page.keyboard.press("ControlOrMeta+z");
  await save(page);
  expect(readStored("en")).toEqual(sample("en"));
});

test("a newer version from another device is not overwritten", async ({ page }) => {
  await edit(page, "en");
  store({ ...sample("en"), title: "From the other device" });
  await editor(page).getByRole("heading", { name: "Skills", exact: true }).click();
  await page.keyboard.type("X");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.getByText("เครื่องอื่นบันทึกฉบับใหม่กว่า")).toBeVisible();
  expect(readStored("en").title).toBe("From the other device");
  await page.getByRole("button", { name: "ใช้ฉบับจากเครื่องอื่น" }).click();
  await expect(editor(page)).toContainText("From the other device");
  await expect(saveStatus(page)).toHaveText("บันทึกแล้ว");
});

test("unsaved changes survive a failed save and a reload", async ({ page, context }) => {
  await edit(page, "en");
  await page.route("**/api/resume/**", (route) => route.abort());
  await editor(page).getByRole("heading", { name: "Skills", exact: true }).click();
  await editor(page).press("End");
  await page.keyboard.type(" and more");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(saveStatus(page)).toContainText("บันทึกไม่สำเร็จ");
  await page.reload();
  await expect(editor(page)).toContainText("Skills and more");
  await page.unroute("**/api/resume/**");
  await page.reload();
  await expect(saveStatus(page)).toHaveText("บันทึกแล้ว");
  expect(readStored("en").sections[1].heading).toBe("Skills and more");
  expect(await context.pages()[0].evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("switching language saves first, and each language keeps its own text", async ({ page }) => {
  await edit(page, "en");
  await editor(page).getByRole("heading", { name: "Skills", exact: true }).click();
  await editor(page).press("End");
  await page.keyboard.type("!!");
  await page.getByRole("link", { name: "ไทย" }).click();
  await expect(editor(page)).toContainText("ทักษะ");
  expect(readStored("en").sections[1].heading).toBe("Skills!!");
  expect(readStored("th")).toEqual(sample("th"));
  await page.goBack();
  await expect(editor(page)).toContainText("Skills!!");
});

test("locking leaves nothing in the browser", async ({ page }) => {
  await edit(page, "en");
  await page.route("**/api/resume/**", (route) => route.abort());
  await editor(page).getByRole("heading", { name: "Skills", exact: true }).click();
  await page.keyboard.type("X");
  page.on("dialog", (dialog) => dialog.accept());
  await revealActions(page);
  await page.getByRole("button", { name: "ล็อก", exact: true }).click();
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("a phone shows the resume without the editor", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    baseURL: test.info().project.use.baseURL,
  });
  await unlock(context, "phone");
  const page = await context.newPage();
  await open(page, "th");
  await expect(page.locator("[data-page]").first()).toBeVisible();
  await expect(editor(page)).toHaveCount(0);
  await context.close();
});

test("zoom changes the screen scale and keeps the printed A4 document", async ({ page }) => {
  await edit(page, "en");
  const sheet = page.locator(".sheets .page").first();
  const width = async () => (await sheet.boundingBox())!.width;
  const fitted = await width();
  await page.getByRole("button", { name: "ขยาย", exact: true }).click();
  await expect.poll(width).toBeCloseTo(fitted * 1.1, 0);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("group", { name: "ขนาดเอกสารบนหน้าจอ" })).toBeHidden();
  await expect(page.locator("[data-page]").first()).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "ปรับให้พอดี" }).click();
  await expect.poll(width).toBeCloseTo(fitted, 0);
});
