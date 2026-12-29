import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { backupSchema, type Backup } from "./backup";
import { photoSchema, type Photo } from "./photo";
import { LANGS, resumeSchema, type Lang, type Resume, type StoredResume } from "./resume";
import { hasSession } from "./session";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "./themes";

type StoredText = { text: string; etag: string };

const SETTINGS = "settings.json";
const PHOTO = "photo.json";

const blobStore = {
  async read(name: string): Promise<StoredText> {
    // The version is read first: if a save lands in between, the worst case is a warning
    // about a conflict, never a silent overwrite.
    const { etag } = await head(name);
    // The cache can be a minute behind the last save.
    const result = await get(name, { access: "private", useCache: false });
    if (result?.statusCode !== 200) throw new Error(`${name} is not in the Blob store`);
    return { text: await new Response(result.stream).text(), etag };
  },

  /** For a file that may not be there yet, and where the last change simply wins. */
  async readLoose(name: string): Promise<string | null> {
    const result = await get(name, { access: "private", useCache: false });
    return result?.statusCode === 200 ? new Response(result.stream).text() : null;
  },

  async writeLoose(name: string, text: string) {
    await put(name, text, {
      access: "private",
      contentType: "application/json",
      allowOverwrite: true,
    });
  },

  async write(name: string, text: string, etag: string) {
    try {
      const result = await put(name, text, {
        access: "private",
        contentType: "application/json",
        allowOverwrite: true,
        ifMatch: etag,
      });
      return result.etag;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return null;
      throw error;
    }
  },
};

/** CONTENT_DIR lets the tests write somewhere else than the real content/. */
const contentDir = () => process.env.CONTENT_DIR ?? path.join(process.cwd(), "content");
// The ignore comment keeps the build from packing the whole project because of this path.
const contentFile = (name: string) => path.join(/*turbopackIgnore: true*/ contentDir(), name);
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

const localStore = {
  async read(name: string): Promise<StoredText> {
    const text = await readFile(/*turbopackIgnore: true*/ contentFile(name), "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return readFile(path.join(process.cwd(), "samples", name), "utf8");
    });
    return { text, etag: hash(text) };
  },

  async readLoose(name: string): Promise<string | null> {
    return readFile(/*turbopackIgnore: true*/ contentFile(name), "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
  },

  async writeLoose(name: string, text: string) {
    await mkdir(contentDir(), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ contentFile(name), text);
  },

  async write(name: string, text: string, etag: string) {
    if ((await localStore.read(name)).etag !== etag) return null;
    await mkdir(contentDir(), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ contentFile(name), text);
    return hash(text);
  },
};

/** Vercel Blob when a store is connected, and content/ on this computer. */
function store() {
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return blobStore;
  if (process.env.VERCEL) throw new Error("No Blob store is connected to this project");
  return localStore;
}

const fileName = (lang: Lang) => `resume-${lang}.json`;

/** Checks the session itself, so no caller can forget to. */
export async function loadResume(lang: Lang): Promise<StoredResume> {
  if (!(await hasSession())) throw new Error("Not signed in");
  const { text, etag } = await store().read(fileName(lang));
  return { resume: resumeSchema.parse(JSON.parse(text)), etag };
}

/** Returns the new version, or null when the stored file is no longer version `etag`. */
export async function saveResume(resume: Resume, etag: string) {
  if (!(await hasSession())) throw new Error("Not signed in");
  return store().write(fileName(resume.lang), JSON.stringify(resume, null, 2), etag);
}

/** The resume matters more than its looks, so this never stops the page from opening. */
async function readExtra<T>(name: string, parse: (json: unknown) => T, missing: T): Promise<T> {
  if (!(await hasSession())) throw new Error("Not signed in");
  try {
    const text = await store().readLoose(name);
    return text === null ? missing : parse(JSON.parse(text));
  } catch (error) {
    console.error(`Reading ${name} failed:`, error);
    return missing;
  }
}

export const loadSettings = () =>
  readExtra<Settings>(SETTINGS, (json) => settingsSchema.parse(json), DEFAULT_SETTINGS);

export const loadPhoto = () =>
  readExtra<Photo>(PHOTO, (json) => photoSchema.parse(json).photo, null);

export async function saveSettings(settings: Settings) {
  if (!(await hasSession())) throw new Error("Not signed in");
  await store().writeLoose(SETTINGS, JSON.stringify(settings, null, 2));
}

export async function savePhoto(photo: Photo) {
  if (!(await hasSession())) throw new Error("Not signed in");
  await store().writeLoose(PHOTO, JSON.stringify({ photo }));
}

/** Unlike the page, this fails when anything cannot be read: a backup has to be complete. */
export async function loadBackup(): Promise<Backup> {
  if (!(await hasSession())) throw new Error("Not signed in");
  const [th, en, settings, photo] = await Promise.all([
    loadResume("th"),
    loadResume("en"),
    store().readLoose(SETTINGS),
    store().readLoose(PHOTO),
  ]);
  return backupSchema.parse({
    app: "new-resume",
    version: 1,
    savedAt: new Date().toISOString(),
    resumes: { th: th.resume, en: en.resume },
    settings: settings === null ? DEFAULT_SETTINGS : JSON.parse(settings),
    photo: photo === null ? null : JSON.parse(photo).photo,
  });
}

/** Trying again after a failure is safe: it writes the same files once more. */
export async function restoreBackup({ resumes, settings, photo }: Backup) {
  if (!(await hasSession())) throw new Error("Not signed in");
  await Promise.all([
    ...LANGS.map((lang) =>
      store().writeLoose(fileName(lang), JSON.stringify(resumes[lang], null, 2)),
    ),
    saveSettings(settings),
    savePhoto(photo),
  ]);
}
