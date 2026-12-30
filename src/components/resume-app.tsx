"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { clearDrafts, hasDrafts } from "@/lib/autosave";
import { forgetOffline, keepForOffline, refreshOffline } from "@/lib/offline";
import type { Photo } from "@/lib/photo";
import { LANGS, type DocumentLayout, type StoredResume } from "@/lib/resume";
import type { Settings } from "@/lib/themes";
import { useAutosave, useAutosaveState, useReloadWhenBack } from "@/lib/use-autosave";
import { supportsDesktopEditor, useCanEdit } from "@/lib/use-can-edit";
import { useResumeSettings } from "@/lib/use-resume-settings";
import { PhotoLayout } from "./document-layout";
import { BackupDialog } from "./backup-dialog";
import { HeaderButton } from "./header-parts";
import { PhotoDialog } from "./photo-dialog";
import { ResumeCanvas } from "./resume-canvas";
import { DocumentOutline, DocumentZoom, ResumeHeader, ResumeTools } from "./resume-workspace-controls";
import { usePageNavigation } from "./use-page-navigation";

const DEFAULT_LAYOUT: DocumentLayout = {};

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
  const [structureEditing, setStructureEditing] = useState(false);
  const [mode, setMode] = useState<"preview" | "paper">("preview");
  const header = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const inlineEditorRef = useRef<HTMLElement | null>(null);
  const unopened = resume.sections.length === 0 && !resume.name && !resume.title && !resume.contact.length;
  const [plainPageCount, setPlainPageCount] = useState(0);
  const {
    settings: appearance,
    update: updateSettings,
    failed: settingsFailed,
    save: saveSettings,
    isPending: isSettingsPending,
  } = useResumeSettings(settings);
  const { theme } = appearance;
  // Older resumes have a per-language layout until a shared style is saved.
  const layout = appearance.layout ?? resume.layout ?? DEFAULT_LAYOUT;
  const [themePages, setThemePages] = useState(0);
  const [goTo, setGoTo] = useState<{ part: string } | null>(null);
  const [photo, setPhoto] = useState(storedPhoto);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoLayoutOpen, setPhotoLayoutOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null);
  const [activePart, setActivePart] = useState("name");
  const [zoom, setZoom] = useState(100);
  const columns = theme === "plain" ? null : theme;
  const pageCount = columns ? themePages : plainPageCount;
  const toolsOpen = mode === "paper";
  const showEditor = toolsOpen && (!columns || structureEditing);
  const pending = status !== "saved";
  const navigation = usePageNavigation(stage, header, !showEditor, pageCount, zoom);

  useEffect(() => {
    void keepForOffline();
  }, []);

  useEffect(() => {
    if (unopened) return;
    document.cookie = `resume-lang=${resume.lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, [resume.lang, unopened]);
  useReloadWhenBack(autosave, !canEdit);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (supportsDesktopEditor() &&
          sessionStorage.getItem("resume-paper-editor") === "on") setMode("paper");
    });
    return () => cancelAnimationFrame(frame);
  }, [stored.resume.lang]);

  function preview() {
    sessionStorage.removeItem("resume-paper-editor");
    setStructureEditing(false);
    setMode("preview");
    void autosave.save();
    void saveSettings();
  }
  function openPaper() {
    setPhotoLayoutOpen(false);
    inlineEditorRef.current?.blur();
    if (canEdit) sessionStorage.setItem("resume-paper-editor", "on");
    setMode("paper");
  }
  function updateLayout(layout: DocumentLayout) {
    updateSettings({ layout });
  }

  /** Saves first, so the page that opens next does not start from an older version. */
  async function saveAndOpen(event: MouseEvent<HTMLAnchorElement>) {
    inlineEditorRef.current?.blur();
    if (!(autosave.getState().status !== "saved" || isSettingsPending()) || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const { href } = event.currentTarget;
    await Promise.all([autosave.save(), saveSettings()]);
    if (!isSettingsPending()) window.location.assign(href);
  }

  function chooseTheme(next: typeof theme) {
    inlineEditorRef.current?.blur();
    setStructureEditing(false);
    updateSettings({ theme: next });
  }

  const editPart = useCallback((part: string) => {
    setMode("paper");
    setStructureEditing(true);
    setGoTo({ part });
  }, []);

  const openPhoto = useCallback(() => {
    setPhotoLayoutOpen(false);
    setPhotoOpen(true);
  }, []);

  function adjustPhotoLayout() {
    setPhotoOpen(false);
    preview();
    setPhotoLayoutOpen(true);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  }

  function photoSaved(next: Photo) {
    setPhoto(next);
    LANGS.forEach((lang) => void refreshOffline(lang));
  }

  async function saveEverything() {
    inlineEditorRef.current?.blur();
    await Promise.all([saveSettings(), autosave.save()]);
    // The other language can have a change that never reached the server.
    return !isSettingsPending() && !hasDrafts(window.localStorage);
  }

  function clearSectionHistory() {
    LANGS.forEach((lang) => localStorage.removeItem("resume-section-" + lang));
  }
  async function restored() {
    clearSectionHistory();
    autosave.discard();
    clearDrafts(window.localStorage);
    await forgetOffline();
    window.location.reload();
  }

  async function lock() {
    inlineEditorRef.current?.blur();
    await saveSettings();
    await autosave.save();
    const unsaved = isSettingsPending() || hasDrafts(window.localStorage);
    if (unsaved && !window.confirm("มีส่วนที่ยังบันทึกไม่ได้ ถ้าล็อกตอนนี้ ส่วนนั้นจะหายไป ล็อกเลยไหม")) {
      return;
    }
    const response = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
    if (!response?.ok) return window.alert("ล็อกไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่");
    clearDrafts(window.localStorage);
    await forgetOffline();
    clearSectionHistory();
    sessionStorage.removeItem("resume-paper-editor");
    // A full reload also drops the resume from memory.
    window.location.reload();
  }

  function exportPdf() {
    inlineEditorRef.current?.blur();
    document.getElementById("document-actions")?.hidePopover();
    requestAnimationFrame(() => window.print());
  }

  return (
    <>
      <ResumeHeader
        headerRef={header}
        autosave={autosave}
        lang={resume.lang}
        showSaveControls={canEdit || pending}
        exportDisabled={unopened || !pageCount}
        settingsFailed={settingsFailed}
        pageCount={pageCount}
        navigation={showEditor ? null : navigation}
        saveAndOpen={saveAndOpen}
        exportPdf={exportPdf}
        openBackup={() => setBackupOpen(true)}
        lock={lock}
      />
      <ResumeTools
        theme={theme}
        hasPhoto={!!photo}
        showEditor={toolsOpen}
        spacing={layout.spacing}
        setToolsHost={setToolsHost}
        chooseTheme={chooseTheme}
        openPhoto={openPhoto}
        toggleEditor={toolsOpen ? preview : openPaper}
        onSpacing={(spacing) => updateLayout({ ...layout, spacing })}
      />
      <main className="safe-main workspace" data-preview={!showEditor || undefined}
        data-paper-editor={toolsOpen || undefined} style={{ "--view-zoom": photoLayoutOpen ? 1 : zoom / 100 } as CSSProperties}>
        {toolsOpen && <DocumentOutline sections={resume.sections} activePart={activePart} editPart={editPart} />}
        <ResumeCanvas
          resume={resume}
          layout={layout}
          autosave={autosave}
          revision={revision}
          columns={columns}
          toolsOpen={toolsOpen}
          editing={showEditor}
          onEditStructure={() => {
            inlineEditorRef.current?.blur();
            setStructureEditing(true);
          }}
          onShowTheme={columns ? () => setStructureEditing(false) : undefined}
          inlineEnabled={!showEditor && !photoLayoutOpen}
          photo={photo}
          stage={stage}
          inlineEditorRef={inlineEditorRef}
          toolsHost={toolsHost}
          goTo={goTo}
          onActivePart={setActivePart}
          onPlainPageCount={setPlainPageCount}
          onThemePageCount={setThemePages}
          onPhoto={openPhoto}
        />
      </main>
      <DocumentZoom hidden={photoLayoutOpen} pageCount={pageCount} zoom={zoom} setZoom={setZoom} />
      {backupOpen && (
        <BackupDialog
          saveFirst={saveEverything}
          onRestored={() => void restored()}
          onClose={() => setBackupOpen(false)}
        />
      )}
      {photoLayoutOpen && (
        <section className="photo-layout-panel no-print" aria-label="ปรับขนาดรูปบน A4">
          <PhotoLayout layout={layout} change={updateLayout} theme={theme} />
          <HeaderButton onClick={() => {
            setPhotoLayoutOpen(false);
            void saveSettings();
          }}>เสร็จแล้ว</HeaderButton>
        </section>
      )}
      {photoOpen && (
        <PhotoDialog onAdjustLayout={adjustPhotoLayout} photo={photo} onSaved={photoSaved} onClose={() => setPhotoOpen(false)} />
      )}
    </>
  );
}
