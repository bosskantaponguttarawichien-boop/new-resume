import { expect, test } from "@playwright/test";
import { sample, sendPin, store, TEST_PIN, unlock } from "./helpers";

const resume = sample("th");
const secrets = [resume.name, resume.contact as string, resume.sections[0].heading];
const leaks = (text: string) => secrets.filter((secret) => text.includes(secret));

test.beforeAll(() => {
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
  await page.getByLabel("ใส่ PIN").fill("00000000");
  await page.getByRole("button", { name: "เปิด" }).click();
  await expect(page.locator("#pin-error")).toHaveText("PIN ไม่ถูกต้อง");

  await page.getByLabel("ใส่ PIN").fill(TEST_PIN);
  await page.getByRole("button", { name: "เปิด" }).click();
  await expect(page.locator(".ProseMirror")).toBeVisible();

  await page.reload();
  await expect(page.locator(".ProseMirror")).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === "session");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await page.getByRole("button", { name: "ล็อก" }).click();
  await expect(page.getByLabel("ใส่ PIN")).toBeVisible();
  expect(leaks(await page.content())).toEqual([]);
});

test("stops even the right PIN after five wrong ones", async ({ context }) => {
  for (let i = 0; i < 5; i++) expect(await sendPin(context, "guesser", "00000000")).toBe(401);
  expect(await sendPin(context, "guesser", TEST_PIN)).toBe(429);
  expect(await sendPin(context, "someone-else", TEST_PIN)).toBe(204);
});
