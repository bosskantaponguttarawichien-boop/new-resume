import { expect, test, type Page } from "@playwright/test";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { revealActions, chooseTheme, open, readPhoto, sample, store, storePhoto, storeTheme, unlock } from "./helpers";

const THEMES = ["เส้นเวลา", "คลาสสิก", "บล็อกสี", "แคปซูล", "ขาวดำ", "โมเสก"];

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.beforeEach(async ({ context }, info) => {
  store(sample("th"));
  store(sample("en"));
  storeTheme("timeline");
  storePhoto(null);
  await unlock(context, `photo-${info.testId}`);
});

/** 1200 x 800: red on the left third, green in the middle, blue on the right. */
async function picture(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 800;
    const context = canvas.getContext("2d")!;
    ["#ff0000", "#00ff00", "#0000ff"].forEach((color, i) => {
      context.fillStyle = color;
      context.fillRect(i * 400, 0, 400, 800);
    });
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "me.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

/** The size, and the main colour at the left, middle and right. */
const look = (page: Page, photo: string) =>
  page.evaluate(async (photo) => {
    const image = new Image();
    image.src = photo;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const colors = [0.02, 0.5, 0.98].map((x) => {
      const rgb = [...context.getImageData(x * image.width, image.height / 2, 1, 1).data].slice(0, 3);
      return "rgb"[rgb.indexOf(Math.max(...rgb))];
    });
    return `${image.width}x${image.height} ${colors.join("")}`;
  }, photo);

async function images(page: Page) {
  const data = await page.pdf({ preferCSSPageSize: true });
  const pdf = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
  const { fnArray } = await (await pdf.getPage(1)).getOperatorList();
  return fnArray.filter((fn: number) => fn === OPS.paintImageXObject).length;
}

const dialog = (page: Page) => page.getByRole("dialog");
const save = async (page: Page) => {
  await dialog(page).getByRole("button", { name: "ใช้รูปนี้" }).click();
  await expect(dialog(page)).toHaveCount(0);
};

test("adds, crops, replaces and removes the photo", async ({ page }) => {
  await open(page, "th");
  expect(await images(page)).toBe(0);
  await revealActions(page);
  await page.getByRole("button", { name: "ใส่รูป" }).click();
  await dialog(page).getByLabel("ไฟล์รูป").setInputFiles(await picture(page));
  await save(page);
  expect(await look(page, readPhoto()!)).toBe("720x720 rgb");

  for (const theme of THEMES) {
    await chooseTheme(page, theme);
    const box = page.locator("[data-page] .photo");
    await expect(box).toHaveCSS("background-image", /^url\("data:image\/jpeg/);
    expect(await images(page), theme).toBeGreaterThan(0);
  }

  // It is there next time, and in the other language.
  await page.goto("/en");
  await expect(page.locator("[data-page] .photo")).toHaveCSS("background-image", /^url\("data:/);

  await page.locator("[data-page] .photo").click();
  await dialog(page).getByLabel("ไฟล์รูป").setInputFiles(await picture(page));
  await dialog(page).getByLabel("ซูม").fill("2");
  const frame = (await dialog(page).getByRole("group").boundingBox())!;
  const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x - frame.width, middle.y, { steps: 4 });
  await page.mouse.up();
  await save(page);
  expect(await look(page, readPhoto()!)).toBe("720x720 bbb");

  page.on("dialog", (question) => question.accept());
  await revealActions(page);
  await page.getByRole("button", { name: "เปลี่ยนรูป" }).click();
  await dialog(page).getByRole("button", { name: "ลบรูป" }).click();
  await revealActions(page);
  await expect(page.getByRole("button", { name: "ใส่รูป" })).toBeVisible();
  expect(readPhoto()).toBeNull();
  expect(await images(page)).toBe(0);
});

test("two fingers zoom the photo", async ({ page, context }) => {
  await open(page, "th");
  await revealActions(page);
  await page.getByRole("button", { name: "ใส่รูป" }).click();
  await dialog(page).getByLabel("ไฟล์รูป").setInputFiles(await picture(page));
  const { x, y, width } = (await dialog(page).getByRole("group").boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", apart: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [-apart, apart].map((shift, id) => ({ x: x + width / 2 + shift, y: y + width / 2, id })),
    });
  await touch("touchStart", 30);
  for (const apart of [40, 50, 60, 70, 80, 90]) await touch("touchMove", apart);
  await touch("touchEnd", 0);
  expect(Number(await dialog(page).getByLabel("ซูม").inputValue())).toBeCloseTo(3, 0);
  await save(page);
  expect(await look(page, readPhoto()!)).toBe("720x720 ggg");
});

test("says so when a file cannot be used or saved, and keeps the old photo", async ({ page }) => {
  await open(page, "th");
  await revealActions(page);
  await page.getByRole("button", { name: "ใส่รูป" }).click();
  const input = dialog(page).getByLabel("ไฟล์รูป");
  await input.setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no") });
  await expect(dialog(page).getByRole("alert")).toContainText("เปิดรูปนี้ไม่ได้");

  await page.route("**/api/photo", (route) => route.fulfill({ status: 502 }));
  await input.setInputFiles(await picture(page));
  await dialog(page).getByRole("button", { name: "ใช้รูปนี้" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("บันทึกรูปไม่สำเร็จ");
  await dialog(page).getByRole("button", { name: "ยกเลิก" }).click();
  await revealActions(page);
  await expect(page.getByRole("button", { name: "ใส่รูป" })).toBeVisible();
  expect(readPhoto()).toBeNull();
});

test("the photo needs the PIN", async ({ page, request, playwright, baseURL }) => {
  await open(page, "th");
  const photo = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    return canvas.toDataURL("image/jpeg");
  });
  storePhoto(photo);
  const stranger = await playwright.request.newContext({ baseURL });
  expect((await stranger.put("/api/photo", { data: { photo: null } })).status()).toBe(401);
  expect(await (await stranger.get("/th")).text()).not.toContain("data:image/jpeg");
  expect(readPhoto()).toBe(photo);
  expect((await request.get("/th")).ok()).toBe(true);
  await stranger.dispose();
});
