"use client";

import { THEME_NAMES, THEMES, type ThemeName } from "@/lib/themes";

export function ThemePicker({ theme, onChoose }: {
  theme: ThemeName;
  onChoose: (theme: ThemeName) => void;
}) {
  return (
    <label className="theme-field">
      ธีม
      <select value={theme} onChange={(event) => onChoose(event.target.value as ThemeName)}>
        {THEME_NAMES.map((name) => <option key={name} value={name}>{THEMES[name]}</option>)}
      </select>
    </label>
  );
}
