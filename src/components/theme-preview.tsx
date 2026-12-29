"use client";

import { useState } from "react";
import type { Resume } from "@/lib/resume";
import { ThemePaper, THEMES, type ThemeName } from "./theme-paper";

/** Shows the saved resume in each theme, to choose from. */
export function ThemePreview({ resume }: { resume: Resume }) {
  const [theme, setTheme] = useState<ThemeName>("timeline");
  const [pageCount, setPageCount] = useState(0);
  const other = resume.lang === "th" ? "en" : "th";

  return (
    <>
      <header className="safe-header no-print sticky top-0 z-10 grid gap-2 bg-[#172a3a] px-4 py-3 text-sm text-white">
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/${resume.lang}`} className="rounded-md px-3 py-2 hover:bg-white/10">
            ← กลับ
          </a>
          <a href={`/${other}/themes`} className="rounded-md px-3 py-2 hover:bg-white/10">
            {other === "th" ? "ไทย" : "English"}
          </a>
          <span role="status" className="text-white/80">
            {pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}
          </span>
          <button
            type="button"
            disabled={pageCount === 0}
            onClick={() => window.print()}
            className="ml-auto rounded-md bg-white px-4 py-2 font-bold text-[#172a3a] hover:bg-white/90 disabled:opacity-50"
          >
            ส่งออก PDF
          </button>
        </div>
        <div role="group" aria-label="ธีม" className="flex gap-1 overflow-x-auto">
          {(Object.keys(THEMES) as ThemeName[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === theme}
              onClick={() => setTheme(name)}
              className="min-h-10 shrink-0 rounded-md px-3 hover:bg-white/10 aria-pressed:bg-white aria-pressed:font-bold aria-pressed:text-[#172a3a]"
            >
              {THEMES[name]}
            </button>
          ))}
        </div>
      </header>
      <main className="safe-main p-3 sm:p-6 print:p-0">
        <ThemePaper key={theme} resume={resume} theme={theme} onPageCount={setPageCount} />
      </main>
    </>
  );
}
