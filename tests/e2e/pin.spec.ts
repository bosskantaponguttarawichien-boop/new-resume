import { expect, test, type Page } from "@playwright/test";
import { revealActions, sample, sendPin, store, storeTheme, TEST_PIN, unlock } from "./helpers";

const resume = sample("th");
const secrets = [resume.name, resume.contact as string, resume.sections[0].heading];
const leaks = (text: string) => secrets.filter((secret) => text.includes(secret));

async function tap(page: Page, pin: string) {
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
}

test.beforeAll(() => {
  storeTheme("plain");
  store(sample("th"));
  store(sample("en"));
});

for (const path of ["/th", "/en"]) {
  test(`${path} sends nothing from the resume without the PIN`, async ({ request }) => {
    const variants: Record<string, string>[] = [
      {},
      { RSC: "1" },
      { RSC: "1", "Next-Router-Prefetch": "1" },
    ];
    for (const headers of variants) {
      const response = await request.get(path, { headers });
      expect(leaks(await response.text())).toEqual([]);
    }
  });
}

test("saving is refused without the PIN", async ({ request }) => {
  const response = await request.put("/api/resume/th", { data: { resume, etag: "any" } });
  expect(response.status()).toBe(401);
  expect(leaks(await response.text())).toEqual([]);
});

test("a made-up session cookie does not work", async ({ context, request }) => {
  const forged = "eyJhbGciOiJub25lIn0.eyJleHAiOjk5OTk5OTk5OTl9.";
  const response = await request.get("/th", { headers: { Cookie: `session=${forged}` } });
  expect(leaks(await response.text())).toEqual([]);
  await unlock(context, "forged-check");
  expect(leaks(await (await context.request.get("/th")).text())).toEqual(secrets);
});

test("unlocks with the PIN, stays unlocked, and locks again", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "ui" });
  await page.goto("/th");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#eef2f7");
  await tap(page, "000000009");
  await page.getByRole("button", { name: "ลบ" }).click();
  await expect(page.locator("[data-filled]")).toHaveAttribute("data-filled", "8");
  await page.getByRole("button", { name: "เปิด" }).click();
  await expect(page.locator("#pin-error")).toHaveText("PIN ไม่ถูกต้อง");

  await expect(page.locator("[data-filled]")).toHaveAttribute("data-filled", "0");
  await tap(page, TEST_PIN);
  await page.getByRole("button", { name: "เปิด" }).click();
  await expect(page.locator("[data-page] h1").first()).toBeVisible();

  await page.reload();
  await expect(page.locator("[data-page] h1").first()).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === "session");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await revealActions(page);
  await page.getByRole("button", { name: "ล็อก", exact: true }).click();
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  expect(leaks(await page.content())).toEqual([]);
});

test("opens by itself after the last digit, once the device knows the length", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "auto" });
  await page.goto("/th");
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  await page.keyboard.type(TEST_PIN);
  await page.keyboard.press("Enter");
  await revealActions(page);
  await page.getByRole("button", { name: "ล็อก", exact: true }).click();

  await tap(page, TEST_PIN);
  await expect(page.locator("[data-page] h1").first()).toBeVisible();
  await revealActions(page);
  await page.getByRole("button", { name: "ล็อก", exact: true }).click();

  // After a wrong PIN it waits for the button, in case the new PIN is longer.
  await tap(page, "00000000");
  await expect(page.locator("#pin-error")).toHaveText("PIN ไม่ถูกต้อง");
  await tap(page, TEST_PIN);
  await page.waitForTimeout(300);
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  await page.getByRole("button", { name: "เปิด" }).click();
  await expect(page.locator("[data-page] h1").first()).toBeVisible();
});

test("stops even the right PIN after five wrong ones", async ({ context }) => {
  for (let i = 0; i < 5; i++) expect(await sendPin(context, "guesser", "00000000")).toBe(401);
  expect(await sendPin(context, "guesser", TEST_PIN)).toBe(429);
  expect(await sendPin(context, "someone-else", TEST_PIN)).toBe(204);
});
