import { describe, expect, it } from "vitest";
import { parseBackup } from "@/lib/backup";
import en from "../../samples/resume-en.json";
import th from "../../samples/resume-th.json";

const backup = {
  app: "new-resume",
  version: 1,
  savedAt: "2026-12-29T10:00:00.000Z",
  resumes: { th, en },
  settings: { theme: "mono" },
  photo: null,
};
const parse = (change: object) => parseBackup(JSON.stringify({ ...backup, ...change }));

describe("backup files", () => {
  it("come back as they were", () => {
    expect(parse({})).toEqual(backup);
  });

  it("are refused when anything is missing, wrong or newer", () => {
    expect(parse({ version: 2 })).toBeNull();
    expect(parse({ app: "other" })).toBeNull();
    expect(parse({ resumes: { th } })).toBeNull();
    expect(parse({ resumes: { th: en, en: th } })).toBeNull();
    expect(parse({ settings: { theme: "gone" } })).toBeNull();
    expect(parse({ photo: "https://example.com/me.jpg" })).toBeNull();
    expect(parseBackup("{")).toBeNull();
  });
});
