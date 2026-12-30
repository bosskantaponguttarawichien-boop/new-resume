"use client";

import dynamic from "next/dynamic";
import { useCallback, useDeferredValue, useMemo, useState, type CSSProperties, type MouseEvent, type RefObject } from "react";
import type { Autosave } from "@/lib/autosave";
import { plainText } from "@/lib/builder";
import { paperField } from "@/lib/paper-text";
import type { Photo } from "@/lib/photo";
import type { DocumentLayout, Resume } from "@/lib/resume";
import type { ColumnTheme } from "@/lib/themes";
import { layoutStyle } from "./document-layout";
import { Paper } from "./paper";
import { editPaperElement, focusPaper } from "./paper-edit";
import { ThemePaper } from "./theme-paper";

// Load the rich-text editor when the document tools are opened.
const ResumeEditor = dynamic(() => import("./resume-editor").then((m) => m.ResumeEditor), {
  ssr: false,
});

export function ResumeCanvas({
  resume, layout, autosave, revision, columns, toolsOpen, editing, inlineEnabled, photo, stage, inlineEditorRef,
  toolsHost, goTo, onActivePart, onPlainPageCount, onThemePageCount, onPhoto, onEditStructure, onShowTheme,
}: {
  resume: Resume;
  layout: DocumentLayout;
  autosave: Autosave;
  revision: number;
  columns: ColumnTheme | null;
  toolsOpen: boolean;
  editing: boolean;
  inlineEnabled: boolean;
  photo: Photo;
  stage: RefObject<HTMLDivElement | null>;
  inlineEditorRef: RefObject<HTMLElement | null>;
  toolsHost: HTMLDivElement | null;
  goTo: { part: string } | null;
  onActivePart: (part: string) => void;
  onPlainPageCount: (count: number) => void;
  onThemePageCount: (count: number) => void;
  onPhoto: () => void;
  onEditStructure: () => void;
  onShowTheme?: () => void;
}) {
  const [editorReady, setEditorReady] = useState(false);
  const [pages, setPages] = useState<number[][]>([]);
  // Typing stays quick while the themed preview catches up.
  const themedDocument = useMemo(() => ({ ...resume, layout }), [resume, layout]);
  const themeResume = useDeferredValue(themedDocument);
  const photoStyle = photo ? { "--photo": `url("${photo}")` } : undefined;
  const onPaginated = useCallback((next: number[][]) => {
    setPages(next);
    onPlainPageCount(next.length);
  }, [onPlainPageCount]);

  function editInline(event: MouseEvent<HTMLDivElement>, target: Element) {
    const host = target.closest<HTMLElement>("[data-form-field], [data-inline-block], [data-edit], [data-block]");
    if (!host?.isConnected || !host.closest("[data-page]") || target.closest(".paper-inline-editor")) return;
    const block = host.dataset.inlineBlock ?? host.dataset.edit ?? host.closest<HTMLElement>("[data-block]")?.dataset.block;
    if (!block) return;
    const label = host.dataset.formField ?? host.dataset.inlineLabel;
    const field = paperField(autosave.getState().resume, block, label);
    if (!field || (host.matches(".contacts, .lead") && !host.dataset.inlineBlock)) return;
    // Only actual text fields are editable.
    if (!label && host.matches("header, .job, .skill, div[data-block]")) return;

    event.preventDefault();
    const name = label ?? { name: "ชื่อและนามสกุล", headline: "ตำแหน่งที่สมัคร" }[block] ?? "ข้อความบน A4";
    inlineEditorRef.current = editPaperElement(host, plainText(field.value), name, (text) => {
      const latest = paperField(autosave.getState().resume, block, label);
      if (latest) autosave.change(latest.write(text));
    }, focusPaper(host));
  }

  function handleMouseDown(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as Element;
    if (inlineEditorRef.current?.isConnected && target.closest("[data-page]") && !target.closest(".paper-inline-editor")) {
      // Keep the current field in place until the click selects the next target.
      event.preventDefault();
    }
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as Element;
    if (inlineEditorRef.current?.isConnected && !target.closest(".paper-inline-editor")) inlineEditorRef.current.blur();
    if (target.closest(".plain-photo, .theme .photo")) {
      onPhoto();
      return;
    }
    if (inlineEnabled && !event.metaKey && !event.ctrlKey && window.getSelection()?.isCollapsed) editInline(event, target);
  }

  return (
    <div
      ref={stage}
      className="document-stage"
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      data-inline={inlineEnabled || undefined}
      data-photo={photo ? layout.photoPosition ?? "right" : undefined}
      data-font={layout.font}
      data-name-size={layout.namePt}
      data-heading-size={layout.headingPt}
      data-body-size={layout.bodyPt}
      data-photo-size={layout.photoMm}
      style={{ ...layoutStyle(layout), ...photoStyle } as CSSProperties}
    >
      {toolsOpen && (
        <ResumeEditor
          key={revision}
          resume={resume}
          pages={pages}
          onChange={(next) => autosave.change({ ...autosave.getState().resume, ...next })}
          onReady={setEditorReady}
          visible={editing}
          onEditStructure={onEditStructure}
          onShowTheme={onShowTheme}
          toolsHost={toolsHost}
          onActivePart={onActivePart}
          goTo={goTo}
        />
      )}
      {(!columns || editing) && (
        <Paper resume={resume} pages={pages} onPaginated={onPaginated}
          show={columns ? "never" : editing && editorReady ? "print" : "always"} />
      )}
      {columns && (
        <div className={`contents ${photo ? "has-photo" : "no-photo"}`} style={photoStyle as CSSProperties}>
          <ThemePaper key={columns} resume={themeResume} theme={columns} onPageCount={onThemePageCount}
            className={editing && editorReady ? "print-only" : ""} />
        </div>
      )}
    </div>
  );
}
