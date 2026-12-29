import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { resumeSchema, type Lang } from "./resume";
import { hasSession } from "./session";

/** Reads from Vercel Blob when a store is connected, and from content/ on this computer. */
async function readText(name: string) {
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) {
    // The cache can be a minute behind the last save.
    const result = await get(name, { access: "private", useCache: false });
    if (result?.statusCode !== 200) throw new Error(`${name} is not in the Blob store`);
    return new Response(result.stream).text();
  }
  if (process.env.VERCEL) throw new Error("No Blob store is connected to this project");
  return readFile(path.join(process.cwd(), "content", name), "utf8");
}

/** Checks the session itself, so no caller can forget to. */
export async function loadResume(lang: Lang) {
  if (!(await hasSession())) throw new Error("Not signed in");
  return resumeSchema.parse(JSON.parse(await readText(`resume-${lang}.json`)));
}
