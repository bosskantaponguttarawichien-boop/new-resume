import { LANGS, type Lang } from "./resume";

const DAY_MS = 24 * 60 * 60 * 1000;

const pagesOf = (lang: Lang) => [`/${lang}`, `/${lang}/themes`];

async function tellWorker(message: { pages: string[]; assets?: string[]; maxAge?: number }) {
  if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage({ type: "keep", ...message });
}

/** Keeps every page on this device, so the app also opens without internet. */
export function keepForOffline() {
  // The first visit loads its files before the worker is there to see them.
  const assets = performance.getEntriesByType("resource").map((entry) => entry.name);
  return tellWorker({ pages: LANGS.flatMap(pagesOf), assets, maxAge: DAY_MS });
}

export const refreshOffline = (lang: Lang) => tellWorker({ pages: pagesOf(lang) });

/** Removes the kept pages when this device is locked. */
export async function forgetOffline() {
  if ("caches" in window) await caches.delete("pages-v1");
}
