"use client";

import type { CSSProperties, ReactNode } from "react";
import type { DocumentLayout } from "@/lib/resume";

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
  } as CSSProperties;
}

type Controls = { layout: DocumentLayout; change: (next: DocumentLayout) => void };

export function PhotoLayout({ layout, change }: Controls) {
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

export function DocumentControls({
  layout,
  change,
  hasPhoto,
  close,
  children,
}: Controls & { hasPhoto: boolean; close: () => void; children: ReactNode }) {
  return (
    <aside className="layout-sheet no-print" aria-label="รูปแบบเอกสาร">
      <div className="form-top">
        <h2>รูปแบบเอกสาร</h2>
        <button type="button" aria-label="ปิดรูปแบบเอกสาร" onClick={close}>×</button>
      </div>
      <fieldset className="spacing-options">
        <legend>ระยะห่าง</legend>
        <div>
          {([["compact", "กะทัดรัด"], ["normal", "ปกติ"], ["loose", "โปร่ง"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={(layout.spacing ?? "normal") === value}
              onClick={() => change({ ...layout, spacing: value === "normal" ? undefined : value })}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <details className="layout-detail">
        <summary>ปรับละเอียด <small>ธีม · ฟอนต์ · ขนาดตัวอักษร · รูป</small></summary>
        {children}
        <div className="layout-fields">
          <label>
            ฟอนต์
            <select
              value={layout.font ?? ""}
              onChange={(e) =>
                change({ ...layout, font: (e.target.value || undefined) as DocumentLayout["font"] })
              }
            >
              <option value="">ตามธีม</option>
              <option value="sans">Noto Sans Thai</option>
              <option value="serif">Noto Serif Thai</option>
              <option value="prompt">Prompt</option>
            </select>
          </label>
          {(
            [
              ["namePt", "ชื่อ", 14, 32],
              ["headingPt", "หัวข้อ", 10, 20],
              ["bodyPt", "เนื้อหา", 8, 14],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <select
                value={layout[key] ?? ""}
                onChange={(e) =>
                  change({ ...layout, [key]: e.target.value ? Number(e.target.value) : undefined })
                }
              >
                <option value="">ตามธีม</option>
                {Array.from({ length: max - min + 1 }, (_, i) => (
                  <option key={i} value={min + i}>
                    {min + i} pt
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {hasPhoto && <PhotoLayout layout={layout} change={change} />}
      </details>
      <button type="button" className="export-action" onClick={close}>เสร็จแล้ว</button>
    </aside>
  );
}
