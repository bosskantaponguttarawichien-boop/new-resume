"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { clearDrafts, hasDrafts } from "@/lib/autosave";
import { forgetOffline, keepForOffline, refreshOffline } from "@/lib/offline";
import type { Photo } from "@/lib/photo";
import { LANGS, type StoredResume } from "@/lib/resume";
import type { Settings } from "@/lib/themes";
import { useAutosave, useAutosaveState, useReloadWhenBack } from "@/lib/use-autosave";
import { useCanEdit } from "@/lib/use-can-edit";
import { useTheme } from "@/lib/use-theme";
import { BackupDialog } from "./backup-dialog";
import {
  BackupButton,
  ConflictNotice,
  HeaderButton,
  InstallButton,
  LanguageNav,
  SaveControls,
  ViewSwitch,
} from "./header-parts";
import { Paper } from "./paper";
import { PhotoDialog } from "./photo-dialog";
import { ThemePaper } from "./theme-paper";
import { ThemePicker } from "./theme-picker";

// Phones and tablets only show the resume, so they never download the editor.
const ResumeEditor = dynamic(() => import("./resume-editor").then((m) => m.ResumeEditor), {
  ssr: false,
});

export function ResumeApp({
  stored,
  settings,
  photo: storedPhoto,
}: {
  stored: StoredResume;
  settings: Settings;
  photo: Photo;
}) {
  const autosave = useAutosave(stored);
  const { resume, status, revision } = useAutosaveState(autosave);
  const canEdit = useCanEdit();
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
    void keepForOffline();
  }, []);
  useReloadWhenBack(autosave, !canEdit);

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
          <LanguageNav current={resume.lang} onOpen={saveAndOpen} />
          <span role="status" className="text-white/80">
            {pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}
          </span>
          {(canEdit || pending) && <SaveControls autosave={autosave} />}
          <span className="ml-auto" />
          <InstallButton />
          <BackupButton onClick={() => setBackupOpen(true)} />
          <HeaderButton onClick={lock}>ล็อก</HeaderButton>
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
          {columns && canEdit && <ViewSwitch editing={editing} onChange={setEditing} />}
        </div>
        {themeFailed && (
          <p role="alert" className="bg-[#fff3d6] px-4 py-2 text-[#4a3510]">
            ยังบันทึกธีมไม่ได้ เปิดครั้งหน้าอาจกลับเป็นธีมเดิม
          </p>
        )}
        <ConflictNotice autosave={autosave} />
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
