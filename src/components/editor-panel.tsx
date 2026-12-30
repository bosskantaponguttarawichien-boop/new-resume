"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { toggleMark } from "@tiptap/pm/commands";
import { type Command } from "@tiptap/pm/state";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  add,
  addSection,
  move,
  partsAt,
  remove,
  setSectionAttr,
  type Part,
} from "@/editor/commands";
import { SAFE_HREF, type SectionType } from "@/lib/resume";

const PART_NAMES: Record<Part, string> = {
  section: "หัวข้อ",
  job: "งาน",
  project: "โปรเจกต์",
  education: "การศึกษา",
  bullet: "รายการ",
  detail: "รายละเอียด",
};

const NEW_SECTIONS: Record<SectionType, string> = {
  text: "ข้อความ",
  labels: "รายการ",
  experience: "ประสบการณ์ทำงาน",
  education: "การศึกษา",
};

/** What can be added from inside each part, besides another one of the same kind. */
const CHILDREN: Partial<Record<string, Exclude<Part, "section">[]>> = {
  labelsSection: ["bullet"],
  experienceSection: ["job"],
  educationSection: ["education"],
  job: ["detail", "project"],
  project: ["bullet"],
  education: ["detail"],
};

function Button({
  label,
  children,
  onClick,
  disabled,
  pressed,
}: {
  label: string;
  children?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      // Keeps the cursor where it is in the text.
      onMouseDown={(event) => {
        if (!event.currentTarget.closest('[data-editor-visible="false"]')) event.preventDefault();
      }}
      onClick={onClick}
      className="min-h-8 min-w-8 rounded-full border border-[#c4d0d7] bg-white px-2 text-sm hover:bg-[#e9f0f4] disabled:opacity-40 aria-pressed:border-[#172a3a] aria-pressed:bg-[#172a3a] aria-pressed:text-white"
    >
      {children ?? label}
    </button>
  );
}

/** Accepts "example.com" and "me@example.com" the way people write them. */
function toHref(input: string) {
  const text = input.trim();
  if (SAFE_HREF.test(text)) return text;
  if (/^[^\s@/:]+@[^\s@/:]+$/.test(text)) return `mailto:${text}`;
  if (/^[^\s:]+\.[^\s:]+(:\d+)?(\/\S*)?$/.test(text)) return `https://${text}`;
  return null;
}

function LinkForm({ editor, href, onClose }: { editor: Editor; href: string; onClose: () => void }) {
  const [invalid, setInvalid] = useState(false);

  const apply = (next: string | null) => {
    const chain = editor.chain().focus();
    // With only a cursor inside a link, the whole link changes.
    if (href) chain.extendMarkRange("link");
    if (next) chain.setMark("link", { href: next });
    else chain.unsetMark("link");
    chain.run();
    onClose();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = toHref(String(new FormData(event.currentTarget).get("href")));
    if (next) apply(next);
    else setInvalid(true);
  };

  return (
    <form onSubmit={submit} className="mt-2 grid gap-2">
      <label className="grid gap-1 text-sm">
        ที่อยู่ลิงก์
        <input
          name="href"
          defaultValue={href}
          autoFocus
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            onClose();
            editor.commands.focus();
          }}
          aria-invalid={invalid}
          className="w-full rounded-md border border-[#8295a2] px-2 py-1.5"
        />
      </label>
      {invalid && (
        <p role="alert" className="text-sm text-[#a3261f]">
          ที่อยู่ลิงก์ไม่ถูกต้อง
        </p>
      )}
      <div className="flex gap-1">
        <button type="submit" className="min-h-8 rounded-md bg-[#172a3a] px-3 text-sm text-white">
          ใส่ลิงก์
        </button>
        {href && <Button label="เอาลิงก์ออก" onClick={() => apply(null)} />}
        <Button label="ยกเลิก" onClick={onClose} />
      </div>
    </form>
  );
}

export function EditorPanel({
  editor, editorVisible, onEditStructure, onShowTheme,
}: {
  editor: Editor;
  editorVisible: boolean;
  onEditStructure: () => void;
  onShowTheme?: () => void;
}) {
  const [linking, setLinking] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor }) => editor.state,
    equalityFn: (a, b) => a === b,
  });

  const { doc, schema, selection } = state;
  const parts = partsAt(state);
  const sections: { pos: number; heading: string; hidden: boolean }[] = [];
  doc.forEach((node, pos) => {
    if (pos === 0) return;
    const heading = node.firstChild!.textContent || "(ไม่มีหัวข้อ)";
    sections.push({ pos, heading, hidden: node.attrs.hidden });
  });

  const run = (command: Command, typeAfter = false) => {
    if (!command(editor.state, editor.view.dispatch)) return;
    if (editorVisible) {
      editor.view.focus();
    } else if (typeAfter) {
      onEditStructure();
      requestAnimationFrame(() => {
        if (!editor.isDestroyed) editor.view.focus();
      });
    }
  };
  const possible = (command: Command) => command(state);
  const rich = selection.$from.parent.type.allowsMarkType(schema.marks.link);
  const href: string = editor.getAttributes("link").href ?? "";
  const canLink = editorVisible && rich && (!selection.empty || href !== "");
  const bold = toggleMark(schema.marks.bold);

  return (
    <aside
      aria-label="เครื่องมือแก้ไข"
      className="editor-tools"
      data-editor-visible={editorVisible}
    >
      <div className="editor-tools-content">
        <div className="flex flex-wrap gap-1">
          <Button
            label="ย้อนกลับ"
            disabled={!editor.can().undo()}
            onClick={() => run(() => editor.commands.undo())}
          >
            ↶
          </Button>
          <Button
            label="ทำซ้ำ"
            disabled={!editor.can().redo()}
            onClick={() => run(() => editor.commands.redo())}
          >
            ↷
          </Button>
          <Button
            label="ตัวหนา"
            disabled={!editorVisible || !possible(bold)}
            pressed={editor.isActive("bold")}
            onClick={() => run(bold)}
          >
            <b>B</b>
          </Button>
          <Button
            label="ลิงก์"
            disabled={!canLink}
            pressed={href !== ""}
            onClick={() => setLinking(!linking)}
          />
          {onShowTheme && (
            editorVisible
              ? <Button label="กลับไปธีมที่เลือก" onClick={onShowTheme} />
              : <Button label="แก้โครงสร้างข้อความ" onClick={onEditStructure} />
          )}
        </div>
        {linking && canLink && (
          <LinkForm key={href} editor={editor} href={href} onClose={() => setLinking(false)} />
        )}

        {parts.map(({ part, pos, node }) => {
          const name = PART_NAMES[part];
          return (
            <section key={part} aria-label={`จัดการ${name}`} className="mt-4">
              <h2 className="mb-1 text-sm font-bold">{name}ที่กำลังแก้</h2>
              <div className="flex flex-wrap gap-1">
                <Button
                  label={`เลื่อน${name}ขึ้น`}
                  disabled={!possible(move(pos, -1))}
                  onClick={() => run(move(pos, -1))}
                >
                  ↑
                </Button>
                <Button
                  label={`เลื่อน${name}ลง`}
                  disabled={!possible(move(pos, 1))}
                  onClick={() => run(move(pos, 1))}
                >
                  ↓
                </Button>
                <Button label={`ลบ${name}`} onClick={() => run(remove(pos))}>
                  ลบ
                </Button>
                {part === "section" && (
                  <Button
                    label="ขึ้นหน้าใหม่"
                    pressed={node.attrs.startOnNewPage}
                    onClick={() =>
                      run(setSectionAttr(pos, "startOnNewPage", !node.attrs.startOnNewPage))
                    }
                  />
                )}
                {CHILDREN[node.type.name]?.map((child) => (
                  <Button
                    key={child}
                    label={`+ ${PART_NAMES[child]}`}
                    onClick={() => run(add(child), true)}
                  />
                ))}
              </div>
            </section>
          );
        })}

        <h2 className="mt-5 mb-1 text-sm font-bold">หัวข้อทั้งหมด</h2>
        <ul>
          {sections.map(({ pos, heading, hidden }) => (
            <li key={pos} className="flex items-center gap-1 border-t border-[#e1e8ec] py-1">
              <span className="min-w-0 flex-1 truncate text-sm">{heading}</span>
              <Button
                label={`${hidden ? "แสดง" : "ซ่อน"} ${heading}`}
                pressed={hidden}
                onClick={() => run(setSectionAttr(pos, "hidden", !hidden))}
              >
                {hidden ? "แสดง" : "ซ่อน"}
              </Button>
            </li>
          ))}
        </ul>

        <h2 className="mt-5 mb-1 text-sm font-bold">เพิ่มหัวข้อ</h2>
        <div className="flex flex-wrap gap-1">
          {(Object.keys(NEW_SECTIONS) as SectionType[]).map((type) => (
            <Button
              key={type}
              label={`เพิ่มหัวข้อ ${NEW_SECTIONS[type]}`}
              onClick={() => run(addSection(type), true)}
            >
              + {NEW_SECTIONS[type]}
            </Button>
          ))}
        </div>
      </div>
    </aside>
  );
}
