"use client";

import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Behavior } from "@/editor/behavior";
import { docToResume, resumeToDoc } from "@/editor/convert";
import { applyPages } from "@/editor/page-breaks";
import { PLACEHOLDERS, schemaExtensions } from "@/editor/schema";
import type { Resume } from "@/lib/resume";
import { cursorIn } from "@/editor/commands";
import { createPortal } from "react-dom";
import { EditorPanel } from "./editor-panel";
import { PaperFrame } from "./paper-frame";

const extensions = [
  ...schemaExtensions,
  Behavior,
  UndoRedo,
  Placeholder.configure({
    includeChildren: true,
    showOnlyCurrent: false,
    placeholder: ({ node }) => PLACEHOLDERS[node.type.name] ?? "",
  }),
];

/** Edits the resume right on the page. Give it a new key to replace the content. */
export function ResumeEditor({
  resume,
  pages,
  onChange,
  onReady,
  visible,
  onEditStructure,
  onShowTheme,
  goTo,
  toolsHost,
  onActivePart,
}: {
  /** The same document used by the themed A4. */
  resume: Resume;
  pages: number[][];
  onChange: (resume: Resume) => void;
  /** Called with true once the editor shows, and with false when it goes away. */
  onReady: (ready: boolean) => void;
  visible: boolean;
  onEditStructure: () => void;
  onShowTheme?: () => void;
  /** Puts the cursor in this part of the resume: a block id, or a line of the header. */
  toolsHost: HTMLDivElement | null;
  onActivePart: (part: string) => void;
  goTo: { part: string } | null;
}) {
  const { lang } = resume;
  const sheetsRef = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions,
    content: resumeToDoc(resume),
    immediatelyRender: false,
    // Its line breaking differs from that of the printed page. See globals.css instead.
    injectCSS: false,
    editorProps: {
      decorations: (state) => DecorationSet.create(state.doc, [
        Decoration.widget(1, () => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "plain-photo";
          button.setAttribute("aria-label", "ปรับรูปโปรไฟล์");
          return button;
        }, { key: "profile-photo", side: -1, ignoreSelection: true }),
      ]),
      attributes: { class: "resume", "aria-label": "เนื้อหา resume", spellcheck: "false" },
    },
    onSelectionUpdate: ({ editor }) => {
      const { $from } = editor.state.selection;
      onActivePart(($from.depth && $from.node(1).attrs.id) || "name");
    },
    onUpdate: ({ editor }) => onChange(docToResume(editor.state.doc, resume.lang)),
  });

  useEffect(() => {
    if (!editor) return;
    onReady(true);
    return () => onReady(false);
  }, [editor, onReady]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed || visible) return;
    const next = editor.schema.nodeFromJSON(resumeToDoc(resume));
    if (!editor.state.doc.eq(next)) {
      editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, next.content)
        .setMeta("preventUpdate", true)
        .setMeta("addToHistory", false));
    }
  }, [editor, resume, visible]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (!visible) return;
    const sheets = sheetsRef.current!;
    const [first, second] = sheets.querySelectorAll<HTMLElement>(".page");
    if (!first || first.offsetWidth === 0) return;
    const scale = first.getBoundingClientRect().width / first.offsetWidth;
    const top = (element: HTMLElement) => element.getBoundingClientRect().top;
    applyPages(editor.view, pages, second ? (top(second) - top(first)) / scale : 0);
    // A longer line moves the next page even when no block changes page.
  }, [editor, pages, resume, visible]);

  useEffect(() => {
    if (!editor || !goTo || !visible) return;
    // After the pages have their place, so that it scrolls to where the text will be.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(show);
    });
    const show = () => {
      cursorIn(goTo.part, docToResume(editor.state.doc, lang))(
        editor.state,
        editor.view.dispatch,
      );
      editor.view.focus();
    };
    return () => cancelAnimationFrame(frame);
  }, [editor, goTo, lang, visible]);

  if (!editor) return null;

  return (
    <div className={`no-print min-w-0 flex-1 items-start ${visible ? "flex" : "hidden"}`}>
      {toolsHost && createPortal(
        <EditorPanel editor={editor} editorVisible={visible} onEditStructure={onEditStructure} onShowTheme={onShowTheme} />,
        toolsHost,
      )}
      <div className="min-w-0 flex-1">
        <PaperFrame>
          <div ref={sheetsRef} className="sheets" aria-hidden>
            {pages.map((_, i) => (
              <div key={i} className="page" />
            ))}
          </div>
          <EditorContent editor={editor} className="page-text" />
        </PaperFrame>
      </div>
    </div>
  );
}
