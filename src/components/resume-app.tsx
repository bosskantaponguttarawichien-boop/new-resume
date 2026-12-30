"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { plainText } from "@/lib/builder";
import { paperField } from "@/lib/paper-text";
import { editPaperElement, focusPaper } from "./paper-edit";
import { clearDrafts, hasDrafts } from "@/lib/autosave";
import { forgetOffline, keepForOffline, refreshOffline } from "@/lib/offline";
import type { Photo } from "@/lib/photo";
import { LANGS, type DocumentLayout, type StoredResume } from "@/lib/resume";
import type { Settings } from "@/lib/themes";
import { useAutosave, useAutosaveState, useReloadWhenBack } from "@/lib/use-autosave";
import { useCanEdit } from "@/lib/use-can-edit";
import { useTheme } from "@/lib/use-theme";
import { layoutStyle, PhotoLayout } from "./document-layout";
import { BackupDialog } from "./backup-dialog";
import {
  ConflictNotice,
  HeaderButton,
  InstallButton,
  LanguageNav,
  SaveControls,
} from "./header-parts";
import { Paper } from "./paper";
import { PhotoDialog } from "./photo-dialog";
import { ThemePaper } from "./theme-paper";
import { ThemePicker } from "./theme-picker";

// Load the rich-text editor when the document tools are opened.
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
  const [mode, setMode] = useState<"preview" | "paper">("preview");
  const stage = useRef<HTMLDivElement>(null);
  const inlineEditor = useRef<HTMLElement | null>(null);
  const layout = resume.layout ?? {};
  const unopened = resume.sections.length === 0 && !resume.name && !resume.title && !resume.contact.length;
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
  const [toolsInitiallyOpen, setToolsInitiallyOpen] = useState(false);
  const [goTo, setGoTo] = useState<{ part: string } | null>(null);
  const [photo, setPhoto] = useState(storedPhoto);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoLayoutOpen, setPhotoLayoutOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null);
  const [activePart, setActivePart] = useState("name");
  const [zoom, setZoom] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const columns = theme === "plain" ? null : theme;
  const pageCount = columns ? themePages : pages.length;
  const showEditor = mode === "paper" && (!columns || editing);
  const pending = status !== "saved";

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
      if (window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 900px)").matches &&
          sessionStorage.getItem("resume-paper-editor") === "on") setMode("paper");
    });
    return () => cancelAnimationFrame(frame);
  }, [stored.resume.lang]);

  const visiblePage = useCallback(() => {
    const boundary = document.querySelector(".workspace-header")?.getBoundingClientRect().bottom ?? 0;
    const sheets = [...(stage.current?.querySelectorAll<HTMLElement>("[data-page]") ?? [])];
    const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    const sheet = (atBottom ? undefined : sheets.find((el) => el.getBoundingClientRect().bottom > boundary)) ?? sheets.at(-1);
    return sheet && { page: Number(sheet.dataset.page), offset: boundary - sheet.getBoundingClientRect().top };
  }, []);
  useEffect(() => {
    if (mode !== "preview") return;
    let frame = 0;
    const track = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setCurrentPage(visiblePage()?.page ?? 1));
    };
    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    };
  }, [mode, pageCount, zoom, visiblePage]);
  function jumpToPage(page: number) {
    const sheet = stage.current?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (!sheet) return;
    const boundary = document.querySelector(".workspace-header")?.getBoundingClientRect().bottom ?? 0;
    window.scrollBy(0, sheet.getBoundingClientRect().top - boundary);
    setCurrentPage(page);
  }
  function preview() {
    sessionStorage.removeItem("resume-paper-editor");
    setMode("preview");
    void autosave.save();
  }
  function openPaper() {
    setPhotoLayoutOpen(false);
    inlineEditor.current?.blur();
    if (canEdit) sessionStorage.setItem("resume-paper-editor", "on");
    setToolsInitiallyOpen(true);
    setEditing(true);
    setMode("paper");
  }
  function editInline(event: MouseEvent<HTMLDivElement>, target: Element) {
    const host = target.closest<HTMLElement>("[data-form-field], [data-inline-block], [data-edit], [data-block]");
    if (!host || !host.closest("[data-page]") || target.closest(".paper-inline-editor")) return;
    const block = host.dataset.inlineBlock ?? host.dataset.edit ?? host.closest<HTMLElement>("[data-block]")?.dataset.block;
    if (!block) return;
    const label = host.dataset.formField ?? host.dataset.inlineLabel;
    const field = paperField(autosave.getState().resume, block, label);
    if (!field || (host.matches(".contacts, .lead") && !host.dataset.inlineBlock)) return;
    // Only actual text fields are editable. Clicking the blank area around a group does nothing.
    if (!label && host.matches("header, .job, .skill, div[data-block]")) return;
    event.preventDefault();
    if (!host.isConnected) return;
    const position = focusPaper(host);
    inlineEditor.current = editPaperElement(host, plainText(field.value), label ?? {
      name: "ชื่อและนามสกุล", headline: "ตำแหน่งที่สมัคร",
    }[block] ?? "ข้อความบน A4", (text) => {
      const latest = paperField(autosave.getState().resume, block, label);
      if (latest) autosave.change(latest.write(text));
    }, position);
  }
  function updateLayout(layout: DocumentLayout) {
    autosave.change({ ...autosave.getState().resume, layout });
  }

  /** Saves first, so the page that opens next does not start from an older version. */
  async function saveAndOpen(event: MouseEvent<HTMLAnchorElement>) {
    inlineEditor.current?.blur();
    if (!(autosave.getState().status !== "saved" || isThemePending()) || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const { href } = event.currentTarget;
    await Promise.all([autosave.save(), saveTheme()]);
    window.location.assign(href);
  }

  function chooseTheme(next: typeof theme) {
    inlineEditor.current?.blur();
    setEditing(false);
    choose(next);
  }

  const editPart = useCallback((part: string) => {
    setMode("paper");
    setEditing(true);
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
    inlineEditor.current?.blur();
    await Promise.all([saveTheme(), autosave.save()]);
    // The other language can have a change that never reached the server.
    return !isThemePending() && !hasDrafts(window.localStorage);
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
    inlineEditor.current?.blur();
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
    clearSectionHistory();
    sessionStorage.removeItem("resume-paper-editor");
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

  function exportPdf() {
    inlineEditor.current?.blur();
    document.getElementById("document-actions")?.hidePopover();
    requestAnimationFrame(() => window.print());
  }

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
            <HeaderButton disabled={unopened || !pageCount} onClick={exportPdf}>ส่งออก PDF</HeaderButton>
            <InstallButton />
            <HeaderButton onClick={() => setBackupOpen(true)}>สำรอง</HeaderButton>
            <HeaderButton onClick={lock}>ล็อก</HeaderButton>
          </div>
        </div>
        {themeFailed && (
          <p role="alert" className="bg-[#fff3d6] px-4 py-2 text-[#4a3510]">
            ยังบันทึกธีมไม่ได้ เปิดครั้งหน้าอาจกลับเป็นธีมเดิม
          </p>
        )}
        <ConflictNotice autosave={autosave} />
        {mode === "preview" && (
          <div className="preview-navigation">
            <select aria-label="ไปที่หน้า" value={pageCount ? Math.min(currentPage, pageCount) : ""} disabled={pageCount < 2}
              onChange={(event) => jumpToPage(Number(event.target.value))}>
              {!pageCount && <option value="">กำลังจัดหน้า…</option>}
              {Array.from({ length: pageCount }, (_, index) => (
                <option key={index} value={index + 1}>หน้า {index + 1} จาก {pageCount}</option>
              ))}
            </select>
          </div>
        )}
      </header>
      <section className="workspace-tools no-print" aria-label="เครื่องมือเรซูเม่">
        <div className="appearance">
          <ThemePicker theme={theme} onChoose={chooseTheme} />
          <HeaderButton onClick={openPhoto}>{photo ? "เปลี่ยนรูป" : "ใส่รูป"}</HeaderButton>
          {mode === "paper" && <HeaderButton onClick={preview}>แก้บน A4</HeaderButton>}
        </div>
        {!showEditor && (
          <button type="button" className="open-editor-tools" aria-expanded={false} onClick={openPaper}>
            <span aria-hidden="true">▸</span> เครื่องมือแก้ไข
          </button>
        )}
        <div ref={setToolsHost} />
      </section>
      <main className="safe-main workspace" data-preview={mode === "preview" || undefined} data-paper-editor={mode === "paper" || undefined} style={{ "--view-zoom": photoLayoutOpen ? 1 : zoom / 100 } as CSSProperties}>
        {mode === "paper" && (
          <aside className="document-rail no-print" aria-label="เอกสาร">
            <h2>เอกสาร</h2>

            <nav className="document-outline" aria-label="ไปที่หัวข้อ">
              {outline.map(({ part, heading, icon }) => (
                <div className="outline-row" key={part}>
                <button type="button" aria-current={mode === "paper" && part === activePart ? "location" : undefined} onClick={() => editPart(part)}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
                    <path d={icon} />
                  </svg>
                  {heading}
                </button>

                </div>
              ))}
            </nav>
          </aside>
        )}
        <div ref={stage} className="document-stage"
          onMouseDown={(event) => {
            const target = event.target as Element;
            if (inlineEditor.current?.isConnected && target.closest("[data-page]") && !target.closest(".paper-inline-editor")) {
              event.preventDefault();
            }
          }}
          data-inline={(mode === "preview" && !photoLayoutOpen) || undefined}
          data-photo={photo ? layout.photoPosition ?? "right" : undefined}
          data-font={layout.font} data-name-size={layout.namePt} data-heading-size={layout.headingPt} data-body-size={layout.bodyPt}
          data-photo-size={layout.photoMm}
          style={{ ...layoutStyle(layout), "--photo": photo ? `url("${photo}")` : undefined } as CSSProperties}
          onClick={(event) => {
            const target = event.target as Element;
            if (inlineEditor.current?.isConnected && !target.closest(".paper-inline-editor")) inlineEditor.current.blur();
            if (target.closest(".plain-photo, .theme .photo")) {
              if (target.closest(".plain-photo")) openPhoto();
              return;
            }
            if (mode === "preview" && !photoLayoutOpen && !event.metaKey && !event.ctrlKey && window.getSelection()?.isCollapsed) editInline(event, target);
          }}>
          {mode === "paper" && (
            <ResumeEditor
              key={revision}
              resume={resume}
              pages={pages}
              onChange={(next) => autosave.change({ ...autosave.getState().resume, ...next })}
              onReady={setEditorReady}
              visible={showEditor}
              toolsHost={toolsHost}
              toolsInitiallyOpen={toolsInitiallyOpen}
              onActivePart={setActivePart}
              goTo={goTo}
            />
          )}
          {(!columns || mode === "paper") && (
            <Paper
              resume={resume}
              pages={pages}
              onPaginated={setPages}
              show={columns ? "never" : showEditor && editorReady ? "print" : "always"}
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
                onPick={mode === "paper" ? editPart : undefined}
                onPickPhoto={openPhoto}
                className={showEditor && editorReady ? "beside-editor" : ""}
              />
            </div>
          )}
        </div>
      </main>
      <div hidden={photoLayoutOpen} className="zoom-tools no-print" role="group" aria-label="ขนาดเอกสารบนหน้าจอ">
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
      {photoLayoutOpen && (
        <section className="photo-layout-panel no-print" aria-label="ปรับขนาดรูปบน A4">
          <PhotoLayout layout={layout} change={updateLayout} />
          <HeaderButton onClick={() => {
            setPhotoLayoutOpen(false);
            void autosave.save();
          }}>เสร็จแล้ว</HeaderButton>
        </section>
      )}
      {photoOpen && (
        <PhotoDialog onAdjustLayout={adjustPhotoLayout} photo={photo} onSaved={photoSaved} onClose={() => setPhotoOpen(false)} />
      )}
    </>
  );
}
