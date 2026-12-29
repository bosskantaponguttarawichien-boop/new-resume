import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { resumeSchema, type Lang, type Resume, type StoredResume } from "./resume";
import { hasSession } from "./session";

type StoredText = { text: string; etag: string };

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
