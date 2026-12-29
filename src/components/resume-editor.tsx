"use client";

import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Behavior } from "@/editor/behavior";
import { docToResume, resumeToDoc } from "@/editor/convert";
import { applyPages } from "@/editor/page-breaks";
import { PLACEHOLDERS, schemaExtensions } from "@/editor/schema";
import type { Resume } from "@/lib/resume";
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
}: {
  /** Becomes the content only when the editor starts. */
  resume: Resume;
  pages: number[][];
  onChange: (resume: Resume) => void;
  /** Called with true once the editor shows, and with false when it goes away. */
  onReady: (ready: boolean) => void;
}) {
  const sheetsRef = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions,
    content: resumeToDoc(resume),
    immediatelyRender: false,
    // Its line breaking differs from that of the printed page. See globals.css instead.
    injectCSS: false,
    editorProps: {
      attributes: { class: "resume", "aria-label": "เนื้อหา resume", spellcheck: "false" },
    },
    onUpdate: ({ editor }) => onChange(docToResume(editor.state.doc, resume.lang)),
  });

  useEffect(() => {
    if (!editor) return;
    onReady(true);
    return () => onReady(false);
  }, [editor, onReady]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const sheets = sheetsRef.current!;
    const [first, second] = sheets.querySelectorAll<HTMLElement>(".page");
    if (!first || first.offsetWidth === 0) return;
    const scale = first.getBoundingClientRect().width / first.offsetWidth;
    const top = (element: HTMLElement) => element.getBoundingClientRect().top;
    applyPages(editor.view, pages, second ? (top(second) - top(first)) / scale : 0);
    // A longer line moves the next page even when no block changes page.
  }, [editor, pages, resume]);

  if (!editor) return null;

  return (
    <div className="no-print flex items-start gap-6">
      <EditorPanel editor={editor} />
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
