"use client";

import { useEffect, useRef } from "react";
import { THEME_NAMES, THEMES, type ThemeName } from "@/lib/themes";

export function ThemePicker({
  theme,
  onChoose,
}: {
  theme: ThemeName;
  onChoose: (theme: ThemeName) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // On a phone the chosen theme can be outside the row.
    const row = rowRef.current!;
    const chosen = row.querySelector<HTMLElement>("[aria-pressed=true]")!;
    row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [theme]);

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="ธีม"
      className="relative flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]"
    >
      {THEME_NAMES.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === theme}
          onClick={() => onChoose(name)}
          className="min-h-10 shrink-0 rounded-md px-3 hover:bg-white/10 aria-pressed:bg-white/20 aria-pressed:font-bold"
        >
          {THEMES[name]}
        </button>
      ))}
    </div>
  );
}
