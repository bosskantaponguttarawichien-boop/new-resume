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

const outlineIcons = {
  profile: "M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  experience: "M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0",
  labels: "M3 6h3m3 0h12 M3 12h3m3 0h12 M3 18h3m3 0h12",
  education: "m2 9 10-5 10 5-10 5z M6 12v5q6 5 12 0v-5",
  text: "M4 6h16 M4 12h16 M4 18h10",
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
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null);
  const [activePart, setActivePart] = useState("name");
  const [zoom, setZoom] = useState(100);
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

  const outline = [
    { part: "name", heading: "โปรไฟล์", icon: outlineIcons.profile },
    ...resume.sections.filter((section) => !section.hidden).map((section) => ({
      part: section.id,
      heading: section.heading || "(ไม่มีหัวข้อ)",
      icon: outlineIcons[section.type],
    })),
  ];

  const appearance = (
    <>
      <ThemePicker theme={theme} onChoose={chooseTheme} />
      <HeaderButton onClick={openPhoto}>{photo ? "เปลี่ยนรูป" : "ใส่รูป"}</HeaderButton>
      {columns && canEdit && <ViewSwitch editing={editing} onChange={setEditing} />}
    </>
  );

  return (
    <>
      <header className="safe-header no-print workspace-header">
        <div className="workspace-bar">
          <strong className="wordmark">
            <svg aria-hidden="true" width="20" height="23" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M3 1.5h9l5 5V22H3z M12 2v5h5" />
            </svg>
            Resume
          </strong>
          {(canEdit || pending) && <SaveControls autosave={autosave} />}
          <LanguageNav current={resume.lang} onOpen={saveAndOpen} />
          <button type="button" className="more-action" popoverTarget="document-actions" aria-label="เมนูเพิ่มเติม">•••</button>
          <div id="document-actions" popover="auto" className="document-actions">
            {!canEdit && appearance}
            <InstallButton />
            <HeaderButton onClick={() => setBackupOpen(true)}>สำรอง</HeaderButton>
            <HeaderButton onClick={lock}>ล็อก</HeaderButton>
          </div>
          <button type="button" aria-label="ส่งออก PDF" className="export-action" disabled={!pageCount} onClick={() => window.print()}>
            <span className="hidden sm:inline">ส่งออก </span>PDF
          </button>
        </div>
        {themeFailed && (
          <p role="alert" className="bg-[#fff3d6] px-4 py-2 text-[#4a3510]">
            ยังบันทึกธีมไม่ได้ เปิดครั้งหน้าอาจกลับเป็นธีมเดิม
          </p>
        )}
        <ConflictNotice autosave={autosave} />
      </header>
      <main className="safe-main workspace" style={{ "--view-zoom": zoom / 100 } as CSSProperties}>
        {canEdit && (
          <aside className="document-rail no-print" aria-label="เอกสาร">
            <h2>เอกสาร</h2>
            <nav className="document-outline" aria-label="ไปที่หัวข้อ">
              {outline.map(({ part, heading, icon }) => (
                <button key={part} type="button" aria-current={part === activePart ? "location" : undefined} onClick={() => editPart(part)}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
                    <path d={icon} />
                  </svg>
                  {heading}
                </button>
              ))}
            </nav>
            <div className="appearance">{appearance}</div>
            <div ref={setToolsHost} />
          </aside>
        )}
        <div className="document-stage">
          {canEdit && (
            <ResumeEditor
              key={revision}
              resume={resume}
              pages={pages}
              onChange={(next) => autosave.change(next)}
              onReady={setEditorReady}
              visible={showEditor}
              toolsHost={toolsHost}
              onActivePart={setActivePart}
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
        </div>
      </main>
      <div className="zoom-tools no-print" role="group" aria-label="ขนาดเอกสารบนหน้าจอ">
        <span role="status" className="page-count">{pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}</span>
        <button type="button" aria-label="ย่อ" disabled={zoom <= 50} onClick={() => setZoom((value) => Math.max(50, value - 10))}>−</button>
        <button type="button" title="ปรับให้พอดี" aria-label="ปรับให้พอดี" onClick={() => setZoom(100)}>{zoom}%</button>
        <button type="button" aria-label="ขยาย" disabled={zoom >= 200} onClick={() => setZoom((value) => Math.min(200, value + 10))}>+</button>
      </div>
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
