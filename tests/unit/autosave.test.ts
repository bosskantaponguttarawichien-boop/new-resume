import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosave, SAVE_DELAY_MS, type SaveResult } from "@/lib/autosave";
import { resumeSchema, storedResumeSchema, type StoredResume } from "@/lib/resume";
import en from "../../samples/resume-en.json";

const resume = resumeSchema.parse(en);
const named = (name: string) => ({ ...resume, name });
const parse = (value: unknown) => storedResumeSchema.safeParse(value).data ?? null;

function setup(answer: (body: StoredResume) => SaveResult | Promise<SaveResult>, etag = "v1") {
  const send = vi.fn(async (body: StoredResume) => answer(body));
  return { send, autosave: new Autosave({ resume, etag }, { storage, send }) };
}

let data: Map<string, string>;
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => void data.set(key, value),
  removeItem: (key: string) => void data.delete(key),
};

beforeEach(() => {
  data = new Map();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("Autosave", () => {
  it("keeps every change in the browser, and saves once after typing stops", async () => {
    const { autosave, send } = setup(() => ({ ok: true, etag: "v2" }));
    for (const name of ["A", "AB", "ABC"]) {
      autosave.change(named(name));
      expect(data.get("draft-en")).toContain(`"name":"${name}"`);
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1000);
    }
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledExactlyOnceWith({ resume: named("ABC"), etag: "v1" });
    expect(autosave.getState().status).toBe("saved");
    expect(data.size).toBe(0);
  });

  it("saves what was typed during a save with the new version", async () => {
    let finish: (result: SaveResult) => void = () => {};
    const { autosave, send } = setup(() => new Promise((resolve) => (finish = resolve)));
    autosave.change(named("A"));
    const saving = autosave.save();
    autosave.change(named("B"));
    finish({ ok: true, etag: "v2" });
    await saving;
    expect(autosave.getState().status).toBe("dirty");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(send).toHaveBeenLastCalledWith({ resume: named("B"), etag: "v2" });
  });

  it("keeps the change when saving fails, and can try again", async () => {
    let online = false;
    const { autosave } = setup(() => {
      if (!online) throw new Error("offline");
      return { ok: true, etag: "v2" };
    });
    autosave.change(named("A"));
    expect(await autosave.save()).toBe(false);
    expect(autosave.getState().status).toBe("failed");
    expect(data.size).toBe(1);
    online = true;
    expect(await autosave.save()).toBe(true);
    expect(data.size).toBe(0);
  });

  it("never overwrites a newer version without asking", async () => {
    const current = { resume: named("Other"), etag: "v9" };
    const { autosave, send } = setup(({ etag }) =>
      etag === "v9" ? { ok: true, etag: "v10" } : { ok: false, current },
    );
    autosave.change(named("Mine"));
    expect(await autosave.save()).toBe(false);
    autosave.change(named("Mine too"));
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(autosave.getState()).toMatchObject({ status: "conflict", resume: named("Mine too") });

    autosave.resolveConflict("mine");
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenLastCalledWith({ resume: named("Mine too"), etag: "v9" });
    expect(autosave.getState().status).toBe("saved");
  });

  it("can take the newer version instead", async () => {
    const current = { resume: named("Other"), etag: "v9" };
    const { autosave } = setup(() => ({ ok: false, current }));
    autosave.change(named("Mine"));
    await autosave.save();
    autosave.resolveConflict("theirs");
    expect(autosave.getState()).toMatchObject({ status: "saved", resume: named("Other"), revision: 1 });
    expect(data.size).toBe(0);
  });

  it("sees its own save that finished after the page was closed", async () => {
    const current = { resume: named("A"), etag: "v2" };
    const { autosave } = setup(() => ({ ok: false, current }));
    autosave.change(named("A"));
    expect(await autosave.save()).toBe(true);
    expect(autosave.getState().status).toBe("saved");
  });

  it("restores and saves a draft of the same version, and asks when it is older", async () => {
    data.set("draft-en", JSON.stringify({ resume: named("Draft"), etag: "v1" }));
    const { autosave, send } = setup(() => ({ ok: true, etag: "v2" }));
    autosave.restoreDraft(parse);
    expect(autosave.getState().resume.name).toBe("Draft");
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);

    data.set("draft-en", JSON.stringify({ resume: named("Draft"), etag: "v0" }));
    const older = setup(() => ({ ok: true, etag: "v2" }));
    older.autosave.restoreDraft(parse);
    expect(older.autosave.getState().status).toBe("conflict");
    expect(older.send).not.toHaveBeenCalled();
  });

  it("ignores a broken draft", () => {
    data.set("draft-en", "{oops");
    const { autosave } = setup(() => ({ ok: true, etag: "v2" }));
    autosave.restoreDraft(parse);
    expect(autosave.getState()).toMatchObject({ status: "saved", resume });
  });
});
