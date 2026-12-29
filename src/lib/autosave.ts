import type { Lang, Resume, StoredResume } from "./resume";

/** Vercel Blob allows about 2,000 writes a month, so typing must not save each time. */
export const SAVE_DELAY_MS = 30_000;

export type SaveStatus = "saved" | "dirty" | "saving" | "failed" | "conflict";

export type AutosaveState = {
  resume: Resume;
  status: SaveStatus;
  error: string;
  /** Goes up when the resume is replaced from outside the editor. */
  revision: number;
};

export type SaveResult =
  | { ok: true; etag: string }
  | { ok: false; current: StoredResume }
  | { ok: false; error: string };

type Options = {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  send: (body: StoredResume) => Promise<SaveResult>;
};

const DRAFT_PREFIX = "draft-";
const draftKey = (lang: Lang) => `${DRAFT_PREFIX}${lang}`;

export function clearDrafts(storage: Storage) {
  Object.keys(storage)
    .filter((key) => key.startsWith(DRAFT_PREFIX))
    .forEach((key) => storage.removeItem(key));
}

export const hasDrafts = (storage: Storage) =>
  Object.keys(storage).some((key) => key.startsWith(DRAFT_PREFIX));

const same = (a: Resume, b: Resume) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Keeps every change in the browser at once, and sends it to the server once typing has
 * stopped for a while. The browser copy goes away as soon as the server has the change.
 */
export class Autosave {
  private state: AutosaveState;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> | undefined;
  /** The newer version another device saved. */
  private theirs: StoredResume | undefined;

  constructor(
    initial: StoredResume,
    private options: Options,
    private etag = initial.etag,
  ) {
    this.state = { resume: initial.resume, status: "saved", error: "", revision: 0 };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  /** Picks up changes that never reached the server, for example after a crash. */
  restoreDraft(parse: (value: unknown) => StoredResume | null) {
    const { lang } = this.state.resume;
    let draft: StoredResume | null = null;
    try {
      draft = parse(JSON.parse(this.options.storage.getItem(draftKey(lang)) ?? "null"));
    } catch {
      // An unreadable draft is as good as none.
    }
    if (!draft || draft.resume.lang !== lang) return;
    if (same(draft.resume, this.state.resume)) {
      this.dropDraft();
      return;
    }
    const server = { resume: this.state.resume, etag: this.etag };
    const revision = this.state.revision + 1;
    if (draft.etag === this.etag) {
      this.set({ resume: draft.resume, status: "dirty", revision });
      // Straight away: the page may have been closed while this very change was on its way.
      void this.save();
    } else {
      this.etag = draft.etag;
      this.theirs = server;
      this.set({ resume: draft.resume, status: "conflict", revision });
    }
  }

  change(resume: Resume) {
    if (same(resume, this.state.resume)) return;
    const conflict = this.state.status === "conflict";
    this.set({ resume, status: conflict ? "conflict" : "dirty", error: "" });
    this.keepDraft();
    if (!conflict) this.schedule();
  }

  /** Resolves to whether everything is on the server. */
  save(): Promise<boolean> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.running) return this.running.then((ok) => ok && this.save());
    if (this.state.status === "saved") return Promise.resolve(true);
    if (this.state.status === "conflict") return Promise.resolve(false);
    this.running = this.sendNow().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  resolveConflict(keep: "mine" | "theirs") {
    if (!this.theirs) return;
    const { resume, etag } = this.theirs;
    this.theirs = undefined;
    this.etag = etag;
    if (keep === "mine") {
      this.set({ status: "dirty" });
      this.keepDraft();
      void this.save();
    } else {
      this.dropDraft();
      this.set({ resume, status: "saved", revision: this.state.revision + 1 });
    }
  }

  /** Drops what was not saved, when the server has something else to show instead. */
  discard() {
    this.dispose();
    this.theirs = undefined;
    this.dropDraft();
    this.set({ status: "saved", error: "" });
  }

  dispose() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private async sendNow() {
    const { resume } = this.state;
    this.set({ status: "saving", error: "" });
    const result = await this.options
      .send({ resume, etag: this.etag })
      .catch((): SaveResult => ({ ok: false, error: "เชื่อมต่อไม่ได้" }));
    const unchanged = this.state.resume === resume;

    // Someone else saving exactly this counts as saved: it was most likely this page,
    // just before it was closed or lost the connection.
    const etag = result.ok
      ? result.etag
      : "current" in result && same(result.current.resume, resume)
        ? result.current.etag
        : null;

    if (etag) {
      this.etag = etag;
      if (unchanged) {
        this.dropDraft();
        this.set({ status: "saved" });
      } else {
        // Typed while saving.
        this.keepDraft();
        this.set({ status: "dirty" });
        this.schedule();
      }
      return true;
    }
    this.dispose();
    if ("current" in result) {
      this.theirs = result.current;
      this.set({ status: "conflict" });
    } else if (!result.ok) {
      this.set({ status: "failed", error: result.error });
    }
    return false;
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  private keepDraft() {
    const draft: StoredResume = { resume: this.state.resume, etag: this.etag };
    try {
      this.options.storage.setItem(draftKey(draft.resume.lang), JSON.stringify(draft));
    } catch {
      // Storage can be full or blocked. The change is still saved to the server.
    }
  }

  private dropDraft() {
    this.options.storage.removeItem(draftKey(this.state.resume.lang));
  }

  private set(change: Partial<AutosaveState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
