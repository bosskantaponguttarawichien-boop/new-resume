import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  open,
  readPhoto,
  revealActions,
  readStored,
  readTheme,
  sample,
  store,
  storePhoto,
  storeTheme,
  unlock,
} from "./helpers";

const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ context }, info) => {
  store(sample("th"));
  store(sample("en"));
  storeTheme("mono");
  storePhoto(PHOTO);
  await unlock(context, `backup-${info.testId}`);
});

const dialog = (page: Page) => page.getByRole("dialog");
async function openDialog(page: Page) {
  await revealActions(page);
  await page.getByRole("button", { name: "สำรอง", exact: true }).click();
}

async function download(page: Page, button: string) {
  const waiting = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: button }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toMatch(/^resume-backup-\d{4}-\d\d-\d\d\.json$/);
  return file.path();
}

test("a backup has everything, also what was just typed, and brings it all back", async ({ page }) => {
  await open(page, "th");
  await page.getByRole("button", { name: "แก้โครงสร้างข้อความ" }).click();
  await page.locator(".ProseMirror h1").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" ใหม่");
  await openDialog(page);
  const file = await download(page, "สร้างไฟล์สำรอง");
  const th = { ...sample("th"), name: `${sample("th").name} ใหม่` };
  expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({
    resumes: { th, en: sample("en") },
    settings: { theme: "mono" },
    photo: PHOTO,
  });

  // Everything changes after that.
  store({ ...sample("th"), name: "ผิด" });
  store({ ...sample("en"), name: "Wrong" });
  storeTheme("plain");
  storePhoto(null);
  await page.goto("/en");
  await expect(page.locator(".ProseMirror h1")).toHaveText("Wrong");
  // A change that cannot be saved must not come back over the restored text.
  await page.route("**/api/resume/en", (route) => route.abort());
  await page.locator(".ProseMirror h1").click();
  await page.keyboard.type("X");
  await openDialog(page);
  await dialog(page).getByLabel("ไฟล์สำรอง").setInputFiles(file);
  await expect(dialog(page)).toContainText(th.name);
  expect(readStored("en").name).toBe("Wrong");
  await dialog(page).getByRole("button", { name: "แทนที่ทั้งหมด" }).click();

  await expect(page.locator(".theme-mono[data-page]").first()).toContainText(sample("en").title);
  expect(readStored("th")).toEqual(th);
  expect(readStored("en")).toEqual(sample("en"));
  expect(readTheme()).toBe("mono");
  expect(readPhoto()).toBe(PHOTO);
  await expect(page.locator("[data-save-status]")).toHaveText("บันทึกแล้ว");
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("nothing changes with a wrong file, or when cancelled", async ({ page }) => {
  await open(page, "en");
  await openDialog(page);
  const input = dialog(page).getByLabel("ไฟล์สำรอง");
  const json = (text: string) => ({ name: "a.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await input.setInputFiles(json('{"resumes":{}}'));
  await expect(dialog(page).getByRole("alert")).toContainText("ไม่ใช่ไฟล์สำรอง");
  await expect(dialog(page).getByRole("button", { name: "แทนที่ทั้งหมด" })).toHaveCount(0);

  const file = readFileSync(await download(page, "สร้างไฟล์สำรอง"), "utf8");
  store({ ...sample("en"), name: "Newer" });
  await input.setInputFiles(json(file));
  await dialog(page).getByRole("button", { name: "ยกเลิก" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(readStored("en").name).toBe("Newer");
});

test("does not make a backup while a change is not saved", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: "แก้โครงสร้างข้อความ" }).click();
  await page.route("**/api/resume/en", (route) => route.abort());
  await page.locator(".ProseMirror h1").click();
  await page.keyboard.type("X");
  await openDialog(page);
  await dialog(page).getByRole("button", { name: "สร้างไฟล์สำรอง" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("ยังบันทึกขึ้นเว็บไม่ได้");
});

test("backups need the PIN, and a broken part is not left out silently", async ({ context, playwright, baseURL }) => {
  const stranger = await playwright.request.newContext({ baseURL });
  const answer = await stranger.get("/api/backup");
  expect(answer.status()).toBe(401);
  expect(await answer.text()).not.toContain(sample("en").name);
  expect((await stranger.put("/api/backup", { data: {} })).status()).toBe(401);
  await stranger.dispose();

  expect((await context.request.put("/api/backup", { data: {} })).status()).toBe(400);
  expect((await context.request.get("/api/backup")).status()).toBe(200);
  storePhoto("broken");
  expect((await context.request.get("/api/backup")).status()).toBe(502);
});
