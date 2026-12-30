"use client";

import type { CSSProperties } from "react";
import type { DocumentLayout } from "@/lib/resume";
import type { ThemeName } from "@/lib/themes";

const fonts = {
  sans: "var(--font-latin),var(--font-thai),sans-serif",
  serif: "var(--font-playfair),var(--font-serif-thai),serif",
  prompt: "var(--font-prompt),var(--font-thai),sans-serif",
};

export function layoutStyle(layout: DocumentLayout): CSSProperties {
  return {
    "--cv-font": layout.font && fonts[layout.font],
    "--cv-name": layout.namePt && layout.namePt + "pt",
    "--cv-heading": layout.headingPt && layout.headingPt + "pt",
    "--cv-body": layout.bodyPt && layout.bodyPt + "pt",
    "--cv-spacing": layout.spacing === "compact" ? 0.89 : layout.spacing === "loose" ? 1.14 : undefined,
    "--cv-photo": (layout.photoMm ?? 28) + "mm",
    "--cv-photo-radius": layout.photoRoundness === undefined ? undefined : `${layout.photoRoundness / 2}%`,
    "--cv-photo-height": layout.photoRoundness === undefined ? undefined : "auto",
    "--cv-photo-aspect": layout.photoRoundness === undefined ? undefined : "1",
  } as CSSProperties;
}

type Controls = { layout: DocumentLayout; change: (next: DocumentLayout) => void };

const spacingOptions = [
  ["compact", "ชิด"],
  ["normal", "ปกติ"],
  ["loose", "ห่าง"],
] as const;

export function SpacingControls({
  spacing = "normal",
  onChange,
}: {
  spacing?: NonNullable<DocumentLayout["spacing"]>;
  onChange: (spacing: NonNullable<DocumentLayout["spacing"]>) => void;
}) {
  return (
    <div className="document-spacing" role="group" aria-label="ระยะห่าง">
      <span aria-hidden="true">ระยะห่าง</span>
      <div>
        {spacingOptions.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={spacing === value} onClick={() => onChange(value)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PhotoLayout({ layout, change, theme }: Controls & { theme: ThemeName }) {
  const themeRoundness = layout.photoPosition ? 100 : theme === "mono" ? 0 : theme === "tiles" ? 50 : 100;
  const roundness = layout.photoRoundness ?? themeRoundness;

  return (
    <fieldset className="layout-fields">
      <legend>รูปบนกระดาษ A4</legend>
      <label>
        ขนาดรูป · {layout.photoMm ?? 28} มม.
        <input
          type="range"
          min="18"
          max="42"
          value={layout.photoMm ?? 28}
          onChange={(e) => change({ ...layout, photoMm: +e.target.value })}
        />
      </label>
      <label>
        ความมน · {layout.photoRoundness === undefined ? "ตามธีม" : `${roundness}%`}
        <input
          type="range"
          min="0"
          max="100"
          aria-label="ความมนของรูป"
          aria-valuetext={roundness === 100 ? "วงกลม" : roundness === 0 ? "มุมเหลี่ยม" : `${roundness}%`}
          value={roundness}
          onChange={(e) => change({ ...layout, photoRoundness: +e.target.value })}
        />
      </label>
      {layout.photoRoundness !== undefined && (
        <button type="button" className="photo-radius-reset" onClick={() => change({ ...layout, photoRoundness: undefined })}>
          ใช้ความมนตามธีม
        </button>
      )}
      <label>
        ตำแหน่งรูป
        <select
          value={layout.photoPosition ?? "theme"}
          onChange={(e) =>
            change({
              ...layout,
              photoPosition:
                e.target.value === "theme" ? undefined : (e.target.value as DocumentLayout["photoPosition"]),
            })
          }
        >
          <option value="theme">ตามธีม</option>
          <option value="left">ซ้าย</option>
          <option value="center">บนกลาง</option>
          <option value="right">ขวา</option>
        </select>
      </label>
    </fieldset>
  );
}
