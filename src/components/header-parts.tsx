"use client";

import { useSyncExternalStore, type ButtonHTMLAttributes, type MouseEvent } from "react";
import type { Autosave, SaveStatus } from "@/lib/autosave";
import { canInstall, install, subscribeInstall } from "@/lib/install";
import { LANGS, type Lang } from "@/lib/resume";
import { useAutosaveState } from "@/lib/use-autosave";

const LANG_NAMES: Record<Lang, string> = { th: "ไทย", en: "English" };

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "บันทึกแล้ว",
  dirty: "ยังไม่ได้บันทึก",
  saving: "กำลังบันทึก…",
  failed: "บันทึกไม่สำเร็จ",
  conflict: "มีฉบับใหม่กว่าจากเครื่องอื่น",
};

export function HeaderButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10" {...props} />;
}

/** Full page loads: the router could show an older copy of the resume. */
export function LanguageNav({
  current,
  onOpen,
}: {
  current: Lang;
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <nav className="flex sm:gap-1" aria-label="ภาษาของ resume">
      {LANGS.map((lang) => (
        <a
          key={lang}
          href={`/${lang}`}
          onClick={onOpen}
          aria-current={lang === current ? "page" : undefined}
          className="rounded-md px-2 py-2 sm:px-3 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:font-bold aria-[current=page]:text-[#172a3a]"
        >
          {LANG_NAMES[lang]}
        </a>
      ))}
    </nav>
  );
}

export function SaveControls({ autosave }: { autosave: Autosave }) {
  const { status, error } = useAutosaveState(autosave);
  return (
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
  );
}

/** Only there when the browser can install the app. */
export function InstallButton() {
  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false);
  return installable && <HeaderButton onClick={() => void install()}>ติดตั้งแอป</HeaderButton>;
}

/** An icon on phones, where the text does not fit. */
export function BackupButton({ onClick }: { onClick: () => void }) {
  return (
    <HeaderButton onClick={onClick}>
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
    </HeaderButton>
  );
}

/** Switches between the editor and the chosen theme. */
export function ViewSwitch({
  editing,
  onChange,
}: {
  editing: boolean;
  onChange: (editing: boolean) => void;
}) {
  return (
    <div role="group" aria-label="มุมมอง" className="flex shrink-0 gap-1">
      {[true, false].map((edit) => (
        <button
          key={String(edit)}
          type="button"
          aria-pressed={edit === editing}
          onClick={() => onChange(edit)}
          className="min-h-10 rounded-md border border-white/40 px-3 hover:bg-white/10 aria-pressed:bg-white aria-pressed:font-bold aria-pressed:text-[#172a3a]"
        >
          {edit ? "แก้ข้อความ" : "ดูตามธีม"}
        </button>
      ))}
    </div>
  );
}

/** Asks which version to keep, after another device saved a newer one. */
export function ConflictNotice({ autosave }: { autosave: Autosave }) {
  if (useAutosaveState(autosave).status !== "conflict") return null;
  return (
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
  );
}
