import type { Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * Compares letters only. A PDF stores "ำ" as two characters, with a tone mark after the
 * first one ("ซ้ำ"). It looks the same, so both sides are brought to that order.
 */
export const letters = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[\s•]/g, "")
    .replace(/([\u0E48-\u0E4B])\u0E4D/g, "\u0E4D$1");

export const screenPages = (page: Page) =>
  page.locator("[data-page]").evaluateAll((pages) => pages.map((p) => p.textContent ?? ""));

export async function readPdf(data: Buffer) {
  const pdf = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pdfPage = await pdf.getPage(n);
    const [, , width, height] = pdfPage.view;
    const { items } = await pdfPage.getTextContent();
    const text = items.map((item) => ("str" in item ? item.str : "")).join("");
    pages.push({ width, height, text });
  }
  return pages;
}
