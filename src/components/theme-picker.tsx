"use client";

import { useId, useRef } from "react";
import { THEME_NAMES, THEMES, type ThemeName } from "@/lib/themes";

export function ThemePicker({ theme, onChoose }: {
  theme: ThemeName;
  onChoose: (theme: ThemeName) => void;
}) {
  const id = useId();
  const dropdown = useRef<HTMLDivElement>(null);

  return (
    <div className="theme-picker">
      <button
        type="button"
        className="theme-field"
        aria-label={`เลือกธีม: ${THEMES[theme]}`}
        popoverTarget={id}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          dropdown.current?.style.setProperty("--dropdown-top", `${bounds.bottom + 4}px`);
          dropdown.current?.style.setProperty("--dropdown-left", `${bounds.left}px`);
        }}
      >
        {THEMES[theme]}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={id} ref={dropdown} popover="auto" className="theme-dropdown" role="group" aria-label="ตัวเลือกธีม">
        {THEME_NAMES.map((name) => (
          <button type="button" key={name} aria-pressed={name === theme} onClick={() => {
            dropdown.current?.hidePopover();
            onChoose(name);
          }}>
            {THEMES[name]}
          </button>
        ))}
      </div>
    </div>
  );
}
