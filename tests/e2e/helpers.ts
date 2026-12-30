import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import type { Lang, Resume } from "../../src/lib/resume";

export const TEST_PIN = "13572468";

export const PORT = Number(process.env.E2E_PORT ?? 3100);

/** Where the app under test keeps its resumes. */
export const CONTENT_DIR = path.join(tmpdir(), `new-resume-e2e-${PORT}`);

const file = (lang: Lang) => path.join(CONTENT_DIR, `resume-${lang}.json`);

export const sample = (lang: Lang): Resume =>
  JSON.parse(readFileSync(`samples/resume-${lang}.json`, "utf8"));

export const readStored = (lang: Lang): Resume => JSON.parse(readFileSync(file(lang), "utf8"));

/** The chosen theme; "plain" when there is none. */
export function storeTheme(theme: string) {
  mkdirSync(CONTENT_DIR, { recursive: true });
  writeFileSync(path.join(CONTENT_DIR, "settings.json"), JSON.stringify({ theme }));
}

/** The stored photo, or none. */
export function storePhoto(photo: string | null) {
  mkdirSync(CONTENT_DIR, { recursive: true });
  writeFileSync(path.join(CONTENT_DIR, "photo.json"), JSON.stringify({ photo }));
}

export const readPhoto = (): string | null =>
  JSON.parse(readFileSync(path.join(CONTENT_DIR, "photo.json"), "utf8")).photo;

export const readTheme = () =>
  JSON.parse(readFileSync(path.join(CONTENT_DIR, "settings.json"), "utf8")).theme;

export const readLayout = () =>
  JSON.parse(readFileSync(path.join(CONTENT_DIR, "settings.json"), "utf8")).layout;

export function store(resume: Resume) {
  mkdirSync(CONTENT_DIR, { recursive: true });
  writeFileSync(file(resume.lang), JSON.stringify(resume, null, 2));
}

/** The same resume with its work experience several times over, to fill more pages. */
export function long(resume: Resume): Resume {
  return {
    ...resume,
    sections: resume.sections.map((section) =>
      section.type === "experience"
        ? {
            ...section,
            jobs: [1, 2, 3, 4].flatMap((n) =>
              section.jobs.map((job) => ({ ...job, id: `${job.id}-${n}` })),
            ),
          }
        : section,
    ),
  };
}

/** Sends the PIN as the given client, and returns the response status. */
export async function sendPin(context: BrowserContext, client: string, pin: string) {
  const response = await context.request.post("/api/session", {
    headers: { "x-forwarded-for": client },
    data: { pin },
  });
  return response.status();
}

export async function unlock(context: BrowserContext, client: string) {
  expect(await sendPin(context, client, TEST_PIN)).toBe(204);
}

export async function open(page: Page, lang: Lang) {
  await page.goto(`/${lang}`);
  if (await page.evaluate(() => matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)").matches)) {
    if (!(await page.evaluate(() => sessionStorage.getItem("resume-paper-editor") === "on"))) {
      await page.getByRole("button", { name: "เครื่องมือแก้ไข" }).click();
    }
  }
  await expect(page.getByRole("status")).toHaveText(/^\d+ หน้า$/);
}

/** Opens secondary actions such as PDF export and backup. */
export async function revealActions(page: Page) {
  const menu = page.locator("#document-actions");
  if (!(await menu.isVisible())) await page.getByRole("button", { name: "เมนูเพิ่มเติม" }).click();
}

export async function chooseTheme(page: Page, label: string) {
  if (await page.locator("#document-actions").isVisible()) await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^เลือกธีม:/ }).click();
  await page.getByRole("group", { name: "ตัวเลือกธีม" }).getByRole("button", { name: label, exact: true }).click();
}
