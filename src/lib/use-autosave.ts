import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Autosave, type SaveResult } from "./autosave";
import { refreshOffline } from "./offline";
import { problemOf, readJson, sendJson } from "./request";
import { storedResumeSchema, type StoredResume } from "./resume";

const REFRESH_AFTER_MS = 5 * 60 * 1000;

async function send(body: StoredResume): Promise<SaveResult> {
  // keepalive lets the request finish when the page is being closed.
  const response = await sendJson("PUT", `/api/resume/${body.resume.lang}`, body, {
    keepalive: true,
  });
  const answer = await readJson(response);
  if (response.ok && answer?.etag) return { ok: true, etag: answer.etag };
  if (response.status === 409 && answer?.current) return { ok: false, current: answer.current };
  return { ok: false, error: problemOf(response, answer) };
}

/** Server rendering has no browser storage; nothing is read or written there. */
const storage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
  removeItem: (key: string) => window.localStorage.removeItem(key),
};

export const useAutosaveState = (autosave: Autosave) =>
  useSyncExternalStore(autosave.subscribe, autosave.getState, autosave.getState);

/** Saves the resume while it is edited, with Ctrl/Cmd+S, and when the page closes. */
export function useAutosave(stored: StoredResume) {
  const [autosave] = useState(() => new Autosave(stored, { storage, send }));
  const { status, resume } = useAutosaveState(autosave);

  useEffect(() => {
    autosave.restoreDraft((value) => storedResumeSchema.safeParse(value).data ?? null);
    const save = () => void autosave.save();
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      save();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pagehide", save);
    window.addEventListener("online", save);
    return () => {
      autosave.dispose();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("online", save);
    };
  }, [autosave]);

  const lastStatus = useRef(status);
  useEffect(() => {
    // Without this, the app would open with the text from before the save when offline.
    if (lastStatus.current === "saving" && status === "saved") void refreshOffline(resume.lang);
    lastStatus.current = status;
  }, [status, resume.lang]);

  return autosave;
}

/** An installed app can stay open for days, while the resume is edited on a computer. */
export function useReloadWhenBack(autosave: Autosave, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > REFRESH_AFTER_MS && navigator.onLine) {
        if (autosave.getState().status === "saved") window.location.reload();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [autosave, enabled]);
}
