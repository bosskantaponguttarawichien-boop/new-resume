// Lets the app open without internet. Only keeps pages that were shown after the PIN, and
// drops them as soon as the server asks for the PIN again.

const PAGES = "pages-v1";
const ASSETS = "assets-v1";
const OFFLINE = "/offline.html";
const APP_PATH = /^\/(th|en)(\/themes)?$/;
const SAVED_AT = "x-saved-at";
/** As long as a session lasts. Without internet nobody else ends it. */
const MAX_PAGE_AGE = 30 * 24 * 60 * 60 * 1000;
const MAX_ASSETS = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(ASSETS)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => ![PAGES, ASSETS].includes(name)).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(openPage(event, url.pathname));
  else if (isAsset(url.pathname)) event.respondWith(asset(request));
});

self.addEventListener("message", (event) => {
  const { type, pages = [], assets = [], maxAge = 0 } = event.data ?? {};
  if (type === "keep") event.waitUntil(keep(pages, assets, maxAge));
});

// These names change with their content, so a kept copy is never out of date.
const isAsset = (path) => path.startsWith("/_next/static/");

async function asset(request) {
  const cache = await caches.open(ASSETS);
  const kept = await cache.match(request, { ignoreVary: true });
  if (kept) return kept;
  const response = await fetch(request);
  if (response.status === 200) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

async function openPage(event, path) {
  try {
    const response = await fetch(event.request);
    if (response.status < 500) {
      if (APP_PATH.test(path)) event.waitUntil(remember(path, response.clone()));
      return response;
    }
    return (await keptPage(path)) ?? response;
  } catch {
    const page = (await keptPage(path)) ?? (path === "/" ? await keptPage("/th") : null);
    return page ?? (await caches.match(OFFLINE)) ?? Response.error();
  }
}

async function keptPage(path) {
  const cache = await caches.open(PAGES);
  const page = await cache.match(path);
  if (!page) return null;
  if (Date.now() - Number(page.headers.get(SAVED_AT)) < MAX_PAGE_AGE) return page;
  await cache.delete(path);
  return null;
}

/** Returns the HTML when the page was kept. */
async function remember(path, response) {
  if (response.status !== 200) return null;
  const html = await response.text();
  if (!html.includes("data-private-page")) {
    // The PIN form: this device is locked, or its session ended.
    await caches.delete(PAGES);
    return null;
  }
  const headers = { "Content-Type": "text/html; charset=utf-8", [SAVED_AT]: String(Date.now()) };
  const cache = await caches.open(PAGES);
  await cache.put(path, new Response(html, { headers })).catch(() => {});
  return html;
}

async function keep(pages, assets, maxAge) {
  const wanted = new Set(assets);
  for (const path of pages.filter((page) => APP_PATH.test(page))) {
    const page = await (await caches.open(PAGES)).match(path);
    if (page && Date.now() - Number(page.headers.get(SAVED_AT)) < maxAge) continue;
    const html = await fetch(path)
      .then((response) => remember(path, response))
      .catch(() => null);
    if (html === null) return;
    for (const [file] of html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)) wanted.add(file);
  }

  const cache = await caches.open(ASSETS);
  await Promise.all(
    [...wanted]
      .map((file) => new URL(file, self.location.origin))
      .filter((url) => url.origin === self.location.origin && isAsset(url.pathname))
      .map((url) => asset(new Request(url)).catch(() => {})),
  );
  // Files of earlier versions of the app pile up. The oldest come first.
  const kept = await cache.keys();
  const old = kept.filter((request) => isAsset(new URL(request.url).pathname));
  await Promise.all(old.slice(0, Math.max(0, old.length - MAX_ASSETS)).map((r) => cache.delete(r)));
}
