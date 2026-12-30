"use client";

import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";

/** A window over the page, open for as long as it is rendered. Close it through the ref. */
export function Dialog({
  ref,
  title,
  busy,
  onClose,
  className,
  closeLabel,
  children,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  title: string;
  /** Keeps Escape from closing it halfway through. */
  busy: boolean;
  onClose: () => void;
  className: string;
  closeLabel?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => ref.current!.showModal(), [ref]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => busy && event.preventDefault()}
      className={`no-print m-auto rounded-3xl p-5 text-sm text-[#172a3a] backdrop:bg-[#172a3a]/60 ${className}`}
    >
      <div className={closeLabel ? "dialog-heading" : undefined}>
        <h2 id={titleId} className="text-lg font-bold">{title}</h2>
        {closeLabel && (
          <button type="button" className="dialog-close" aria-label={closeLabel}
            disabled={busy} onClick={() => ref.current?.close()}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
              <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}

const QUIET = "border border-[#8295a2] hover:bg-[#eef2f5]";
const STRONG = "bg-[#284c78] font-bold text-white hover:bg-[#274f68]";

export function DialogButton({
  strong = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { strong?: boolean }) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-full px-4 disabled:opacity-50 ${strong ? STRONG : QUIET} ${className}`}
      {...props}
    />
  );
}

/** Hidden: a button opens it through the ref. */
export function FileInput({
  ref,
  label,
  accept,
  onPick,
}: {
  ref: RefObject<HTMLInputElement | null>;
  label: string;
  accept: string;
  onPick: (file: File) => void;
}) {
  return (
    <input
      ref={ref}
      type="file"
      accept={accept}
      aria-label={label}
      onChange={(event) => {
        const file = event.target.files?.[0];
        // Choosing the same file again has to count as a change.
        event.target.value = "";
        if (file) onPick(file);
      }}
      className="sr-only"
      tabIndex={-1}
    />
  );
}
