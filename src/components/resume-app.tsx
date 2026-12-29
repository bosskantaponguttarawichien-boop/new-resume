"use client";

import dynamic from "next/dynamic";
import { useCallback, useDeferredValue, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from "react";
import { Autosave, clearDrafts, hasDrafts, type SaveResult, type SaveStatus } from "@/lib/autosave";
import { canInstall, install, subscribeInstall } from "@/lib/install";
import { forgetOffline, keepForOffline, refreshOffline } from "@/lib/offline";
import type { Photo } from "@/lib/photo";
import { LANGS, storedResumeSchema, type StoredResume } from "@/lib/resume";
import type { Settings } from "@/lib/themes";
import { useTheme } from "@/lib/use-theme";
import { BackupDialog } from "./backup-dialog";
import { Paper } from "./paper";
import { PhotoDialog } from "./photo-dialog";
import { ThemePaper } from "./theme-paper";
import { ThemePicker } from "./theme-picker";

// Phones and tablets only show the resume, so they never download the editor.
const ResumeEditor = dynamic(() => import("./resume-editor").then((m) => m.ResumeEditor), {
  ssr: false,
});

const LANG_NAMES = { th: "ไทย", en: "English" };

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "บันทึกแล้ว",
  dirty: "ยังไม่ได้บันทึก",
  saving: "กำลังบันทึก…",
  failed: "บันทึกไม่สำเร็จ",
  conflict: "มีฉบับใหม่กว่าจากเครื่องอื่น",
};

const REFRESH_AFTER_MS = 5 * 60 * 1000;

const CAN_EDIT = "(hover: hover) and (pointer: fine) and (min-width: 900px)";

function useCanEdit() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(CAN_EDIT);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(CAN_EDIT).matches,
    () => false,
  );
}

async function send(body: StoredResume): Promise<SaveResult> {
  const response = await fetch(`/api/resume/${body.resume.lang}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Lets the request finish when the page is being closed.
    keepalive: true,
  });
  const answer = await response.json().catch(() => null);
  if (response.ok && answer?.etag) return { ok: true, etag: answer.etag };
  if (response.status === 409 && answer?.current) return { ok: false, current: answer.current };
  return { ok: false, error: answer?.error ?? `server ตอบ ${response.status}` };
}

/** Server rendering has no browser storage; nothing is read or written there. */
const storage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
  removeItem: (key: string) => window.localStorage.removeItem(key),
};

export function ResumeApp({
  stored,
  settings,
  photo: storedPhoto,
}: {
  stored: StoredResume;
  settings: Settings;
  photo: Photo;
}) {
  const [autosave] = useState(() => new Autosave(stored, { storage, send }));
  const { resume, status, error, revision } = useSyncExternalStore(
    autosave.subscribe,
    autosave.getState,
    autosave.getState,
  );
  const canEdit = useCanEdit();
  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false);
  const [editorReady, setEditorReady] = useState(false);
  const [pages, setPages] = useState<number[][]>([]);
  const {
    theme,
    choose,
    failed: themeFailed,
    save: saveTheme,
    isPending: isThemePending,
  } = useTheme(settings);
  const [themePages, setThemePages] = useState(0);
  // Typing stays quick while the other theme catches up.
  const themeResume = useDeferredValue(resume);
  const [editing, setEditing] = useState(false);
  const [goTo, setGoTo] = useState<{ part: string } | null>(null);
  const [photo, setPhoto] = useState(storedPhoto);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const columns = theme === "plain" ? null : theme;
  const pageCount = columns ? themePages : pages.length;
  const showEditor = canEdit && (!columns || editing);
  const pending = status !== "saved";

  const onPaginated = useCallback((next: number[][]) => {
    setPages((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  }, []);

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

  useEffect(() => {
    void keepForOffline();
  }, []);

  const lastStatus = useRef(status);
  useEffect(() => {
    // Without this, the app would open with the text from before the save when offline.
    if (lastStatus.current === "saving" && status === "saved") void refreshOffline(resume.lang);
    lastStatus.current = status;
  }, [status, resume.lang]);

  useEffect(() => {
    // An installed app can stay open for days, while the resume is edited on a computer.
    if (canEdit) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > REFRESH_AFTER_MS && navigator.onLine) {
        if (autosave.getState().status === "saved") window.location.reload();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [autosave, canEdit]);

  /** Saves first, so the page that opens next does not start from an older version. */
  async function saveAndOpen(event: MouseEvent<HTMLAnchorElement>) {
    if (!(pending || isThemePending()) || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const { href } = event.currentTarget;
    await Promise.all([autosave.save(), saveTheme()]);
    window.location.assign(href);
  }

  function chooseTheme(next: typeof theme) {
    setEditing(false);
    choose(next);
  }

  const editPart = useCallback((part: string) => {
    setEditing(true);
    setGoTo({ part });
  }, []);

  const openPhoto = useCallback(() => setPhotoOpen(true), []);

  function photoSaved(next: Photo) {
    setPhoto(next);
    LANGS.forEach((lang) => void refreshOffline(lang));
  }

  async function saveEverything() {
    await Promise.all([saveTheme(), autosave.save()]);
    // The other language can have a change that never reached the server.
    return !isThemePending() && !hasDrafts(window.localStorage);
  }

  async function restored() {
    autosave.discard();
    clearDrafts(window.localStorage);
    await forgetOffline();
    window.location.reload();
  }

  async function lock() {
    await saveTheme();
    await autosave.save();
    const unsaved = hasDrafts(window.localStorage);
    if (unsaved && !window.confirm("มีส่วนที่ยังบันทึกไม่ได้ ถ้าล็อกตอนนี้ ส่วนนั้นจะหายไป ล็อกเลยไหม")) {
      return;
    }
    const response = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
    if (!response?.ok) return window.alert("ล็อกไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่");
    clearDrafts(window.localStorage);
    await forgetOffline();
    // A full reload also drops the resume from memory.
    window.location.reload();
  }

  return (
    <>
      <header className="safe-header no-print sticky top-0 z-10 bg-[#172a3a] text-sm text-white">
        <div className="flex flex-wrap items-center gap-x-0.5 gap-y-2 px-2 py-3 sm:gap-x-4 sm:px-4">
          {/* Full page loads: the router could show an older copy of the resume. */}
          <nav className="flex sm:gap-1" aria-label="ภาษาของ resume">
            {LANGS.map((lang) => (
              <a
                key={lang}
                href={`/${lang}`}
                onClick={saveAndOpen}
                aria-current={lang === resume.lang ? "page" : undefined}
                className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:font-bold aria-[current=page]:text-[#172a3a]"
              >
                {LANG_NAMES[lang]}
              </a>
            ))}
          </nav>
          <span role="status" className="text-white/80">
            {pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}
          </span>
          {(canEdit || pending) && (
            <>
              <span data-save-status={status} aria-live="polite">
                {STATUS_TEXT[status]}
                {error && ` (${error})`}
              </span>
              <button
                type="button"
                disabled={status !== "dirty" && status !== "failed"}
                // Keeps the cursor in the text, so typing and undo go on after saving.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void autosave.save()}
                className="rounded-md border border-white/40 px-3 py-2 hover:bg-white/10 disabled:opacity-50"
              >
                บันทึก
              </button>
            </>
          )}
          <span className="ml-auto" />
          {installable && (
            <button
              type="button"
              onClick={() => void install()}
              className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10"
            >
              ติดตั้งแอป
            </button>
          )}
          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10"
          >
            <span className="sr-only sm:not-sr-only">สำรอง</span>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-5 sm:hidden"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4v10M8 10.500l4 4 4-4M4 16v3a1.500 1.500 0 0 0 1.500 1.500h13A1.500 1.500 0 0 0 20 19v-3" />
            </svg>
          </button>
          <button
            type="button"
            onClick={lock}
            className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10"
          >
            ล็อก
          </button>
          <button
            type="button"
            disabled={pageCount === 0}
            onClick={() => window.print()}
            className="rounded-md bg-white px-3 py-2 sm:px-4 font-bold text-[#172a3a] hover:bg-white/90 disabled:opacity-50"
          >
            ส่งออก PDF
          </button>
        </div>
        <div className="flex items-center gap-4 px-2 pb-2 sm:px-4">
          <ThemePicker theme={theme} onChoose={chooseTheme} />
          {columns && (
            <button
              type="button"
              onClick={openPhoto}
              className="ml-auto min-h-10 shrink-0 rounded-md border border-white/40 px-3 hover:bg-white/10"
            >
              {photo ? "เปลี่ยนรูป" : "ใส่รูป"}
            </button>
          )}
          {columns && canEdit && (
            <div role="group" aria-label="มุมมอง" className="flex shrink-0 gap-1">
              {[true, false].map((edit) => (
                <button
                  key={String(edit)}
                  type="button"
                  aria-pressed={edit === editing}
                  onClick={() => setEditing(edit)}
                  className="min-h-10 rounded-md border border-white/40 px-3 hover:bg-white/10 aria-pressed:bg-white aria-pressed:font-bold aria-pressed:text-[#172a3a]"
                >
                  {edit ? "แก้ข้อความ" : "ดูตามธีม"}
                </button>
              ))}
            </div>
          )}
        </div>
        {themeFailed && (
          <p role="alert" className="bg-[#fff3d6] px-4 py-2 text-[#4a3510]">
            ยังบันทึกธีมไม่ได้ เปิดครั้งหน้าอาจกลับเป็นธีมเดิม
          </p>
        )}
        {status === "conflict" && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 bg-[#fff3d6] px-4 py-3 text-[#4a3510]"
          >
            <p>เครื่องอื่นบันทึกฉบับใหม่กว่าไปแล้ว จะเก็บฉบับไหนไว้ อีกฉบับจะหายไป</p>
            <button
              type="button"
              onClick={() => autosave.resolveConflict("mine")}
              className="rounded-md border border-current px-3 py-1.5"
            >
              เก็บฉบับในเครื่องนี้
            </button>
            <button
              type="button"
              onClick={() => autosave.resolveConflict("theirs")}
              className="rounded-md border border-current px-3 py-1.5"
            >
              ใช้ฉบับจากเครื่องอื่น
            </button>
          </div>
        )}
      </header>
      <main className="safe-main flex items-start gap-6 p-3 sm:p-6 print:block print:p-0">
        {canEdit && (
          <ResumeEditor
            key={revision}
            resume={resume}
            pages={pages}
            onChange={(next) => autosave.change(next)}
            onReady={setEditorReady}
            visible={showEditor}
            goTo={goTo}
          />
        )}
        {(!columns || canEdit) && (
          <Paper
            resume={resume}
            pages={pages}
            onPaginated={onPaginated}
            show={columns ? "never" : canEdit && editorReady ? "print" : "always"}
          />
        )}
        {columns && (
          <div
            className={`contents ${photo ? "has-photo" : "no-photo"}`}
            style={photo ? ({ "--photo": `url("${photo}")` } as CSSProperties) : undefined}
          >
            <ThemePaper
              key={columns}
              resume={themeResume}
              theme={columns}
              onPageCount={setThemePages}
              onPick={canEdit ? editPart : undefined}
              onPickPhoto={openPhoto}
              className={showEditor && editorReady ? "beside-editor" : ""}
            />
          </div>
        )}
      </main>
      {backupOpen && (
        <BackupDialog
          saveFirst={saveEverything}
          onRestored={() => void restored()}
          onClose={() => setBackupOpen(false)}
        />
      )}
      {photoOpen && (
        <PhotoDialog photo={photo} onSaved={photoSaved} onClose={() => setPhotoOpen(false)} />
      )}
    </>
  );
}
