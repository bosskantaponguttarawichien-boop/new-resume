import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NEW_DRAFT } from "./resume";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";

type StoredText = { text: string; etag: string };

const OPTIONS = {
  access: "private",
  contentType: "application/json",
  allowOverwrite: true,
} as const;

const blobStore = {
  async read(name: string): Promise<StoredText | null> {
    // The version is read first: if a save lands in between, the worst case is a warning
    // about a conflict, never a silent overwrite.
    const metadata = await head(name).catch((error) => {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    });
    if (!metadata) return null;
    const { etag } = metadata;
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
    await put(name, text, OPTIONS);
  },

  async write(name: string, text: string, etag: string) {
    if (etag === NEW_DRAFT) {
      try {
        return (await put(name, text, { ...OPTIONS, allowOverwrite: false, addRandomSuffix: false })).etag;
      } catch (error) {
        if (await blobStore.read(name)) return null;
        throw error;
      }
    }
    try {
      const result = await put(name, text, { ...OPTIONS, ifMatch: etag });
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
  async read(name: string): Promise<StoredText | null> {
    const text = await readFile(/*turbopackIgnore: true*/ contentFile(name), "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    return text === null ? null : { text, etag: hash(text) };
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
    if (etag === NEW_DRAFT) {
      await mkdir(contentDir(), { recursive: true });
      // Publish the complete file atomically. A competing first save can immediately read it.
      const pending = contentFile(`.${name}.${randomUUID()}.tmp`);
      await writeFile(/*turbopackIgnore: true*/ pending, text);
      try {
        await link(/*turbopackIgnore: true*/ pending, /*turbopackIgnore: true*/ contentFile(name));
        return hash(text);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") return null;
        throw error;
      } finally {
        await unlink(/*turbopackIgnore: true*/ pending);
      }
    }
    if ((await localStore.read(name))?.etag !== etag) return null;
    await mkdir(contentDir(), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ contentFile(name), text);
    return hash(text);
  },
};

/** Vercel Blob when a store is connected, and content/ on this computer. */
export function store() {
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return blobStore;
  if (process.env.VERCEL) throw new Error("No Blob store is connected to this project");
  return localStore;
}
