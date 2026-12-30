"use client";

import type { Dispatch, MouseEvent, RefObject, SetStateAction } from "react";
import type { Autosave } from "@/lib/autosave";
import type { DocumentLayout, Lang, Resume } from "@/lib/resume";
import type { ThemeName } from "@/lib/themes";
import { SpacingControls } from "./document-layout";
import { ConflictNotice, HeaderButton, InstallButton, LanguageNav, SaveControls } from "./header-parts";
import { ThemePicker } from "./theme-picker";

const outlineIcons = {
  profile: "M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  experience: "M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0",
  labels: "M3 6h3m3 0h12 M3 12h3m3 0h12 M3 18h3m3 0h12",
  education: "m2 9 10-5 10 5-10 5z M6 12v5q6 5 12 0v-5",
  text: "M4 6h16 M4 12h16 M4 18h10",
};

export function ResumeHeader({
  headerRef, autosave, lang, showSaveControls, exportDisabled, settingsFailed,
  pageCount, navigation, saveAndOpen, exportPdf, openBackup, lock,
}: {
  headerRef: RefObject<HTMLElement | null>;
  autosave: Autosave;
  lang: Lang;
  showSaveControls: boolean;
  exportDisabled: boolean;
  settingsFailed: boolean;
  pageCount: number;
  navigation: { currentPage: number; jumpToPage: (page: number) => void } | null;
  saveAndOpen: (event: MouseEvent<HTMLAnchorElement>) => void;
  exportPdf: () => void;
  openBackup: () => void;
  lock: () => void;
}) {
  return (
    <header ref={headerRef} className="safe-header no-print workspace-header">
      <div className="workspace-bar">
        <strong className="wordmark">
          <svg aria-hidden="true" width="20" height="23" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M3 1.5h9l5 5V22H3z M12 2v5h5" />
          </svg>
          Resume
        </strong>
        {showSaveControls && <SaveControls autosave={autosave} />}
        <LanguageNav current={lang} onOpen={saveAndOpen} />
        <button type="button" className="more-action" popoverTarget="document-actions" aria-label="เมนูเพิ่มเติม">•••</button>
        <div id="document-actions" popover="auto" className="document-actions">
          <HeaderButton disabled={exportDisabled} onClick={exportPdf}>ส่งออก PDF</HeaderButton>
          <InstallButton />
          <HeaderButton onClick={openBackup}>สำรอง</HeaderButton>
          <HeaderButton onClick={lock}>ล็อก</HeaderButton>
        </div>
      </div>
      {settingsFailed && (
        <p role="alert" className="bg-[#fff3d6] px-4 py-2 text-[#4a3510]">
          ยังบันทึกรูปแบบไม่ได้ กรุณาลองใหม่เมื่อเชื่อมต่ออินเทอร์เน็ต
        </p>
      )}
      <ConflictNotice autosave={autosave} />
      {navigation && (
        <div className="preview-navigation">
          <select aria-label="ไปที่หน้า" value={pageCount ? Math.min(navigation.currentPage, pageCount) : ""} disabled={pageCount < 2}
            onChange={(event) => navigation.jumpToPage(Number(event.target.value))}>
            {!pageCount && <option value="">กำลังจัดหน้า…</option>}
            {Array.from({ length: pageCount }, (_, index) => (
              <option key={index} value={index + 1}>หน้า {index + 1} จาก {pageCount}</option>
            ))}
          </select>
        </div>
      )}
    </header>
  );
}

export function ResumeTools({
  theme, hasPhoto, showEditor, spacing, setToolsHost, chooseTheme, openPhoto, toggleEditor, onSpacing,
}: {
  theme: ThemeName;
  hasPhoto: boolean;
  showEditor: boolean;
  spacing?: DocumentLayout["spacing"];
  setToolsHost: (element: HTMLDivElement | null) => void;
  chooseTheme: (theme: ThemeName) => void;
  openPhoto: () => void;
  toggleEditor: () => void;
  onSpacing: (spacing: NonNullable<DocumentLayout["spacing"]>) => void;
}) {
  return (
    <section className="workspace-tools no-print" aria-label="เครื่องมือเรซูเม่">
      <div className="appearance">
        <ThemePicker theme={theme} onChoose={chooseTheme} />
        <HeaderButton onClick={openPhoto}>{hasPhoto ? "เปลี่ยนรูป" : "ใส่รูป"}</HeaderButton>
        <HeaderButton aria-expanded={showEditor} aria-controls="document-tools" onClick={toggleEditor}>
          เครื่องมือแก้ไข
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </HeaderButton>
      </div>
      <div id="document-tools">
        {showEditor && <SpacingControls spacing={spacing} onChange={onSpacing} />}
        <div ref={setToolsHost} />
      </div>
    </section>
  );
}

export function DocumentOutline({
  sections, activePart, editPart,
}: {
  sections: Resume["sections"];
  activePart: string;
  editPart: (part: string) => void;
}) {
  const outline = [
    { part: "name", heading: "โปรไฟล์", icon: outlineIcons.profile },
    ...sections.filter((section) => !section.hidden).map((section) => ({
      part: section.id,
      heading: section.heading || "(ไม่มีหัวข้อ)",
      icon: outlineIcons[section.type],
    })),
  ];

  return (
    <aside className="document-rail no-print" aria-label="เอกสาร">
      <h2>เอกสาร</h2>
      <nav className="document-outline" aria-label="ไปที่หัวข้อ">
        {outline.map(({ part, heading, icon }) => (
          <div className="outline-row" key={part}>
            <button type="button" aria-current={part === activePart ? "location" : undefined} onClick={() => editPart(part)}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
                <path d={icon} />
              </svg>
              {heading}
            </button>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function DocumentZoom({
  hidden, pageCount, zoom, setZoom,
}: {
  hidden: boolean;
  pageCount: number;
  zoom: number;
  setZoom: Dispatch<SetStateAction<number>>;
}) {
  return (
    <div hidden={hidden} className="zoom-tools no-print" role="group" aria-label="ขนาดเอกสารบนหน้าจอ">
      <span role="status" className="page-count">{pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}</span>
      <button type="button" aria-label="ย่อ" disabled={zoom <= 50} onClick={() => setZoom((value) => Math.max(50, value - 10))}>−</button>
      <button type="button" title="ปรับให้พอดี" aria-label="ปรับให้พอดี" onClick={() => setZoom(100)}>{zoom}%</button>
      <button type="button" aria-label="ขยาย" disabled={zoom >= 200} onClick={() => setZoom((value) => Math.min(200, value + 10))}>+</button>
    </div>
  );
}
