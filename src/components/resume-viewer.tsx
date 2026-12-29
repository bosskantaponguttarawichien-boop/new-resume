"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LANGS, type Resume } from "@/lib/resume";
import { Paper } from "./paper";

const LANG_NAMES = { th: "ไทย", en: "English" };

/** Repeats the work experience, to check resumes that run over several pages. */
function withLongContent(resume: Resume): Resume {
  return {
    ...resume,
    sections: resume.sections.map((section) =>
      section.type === "experience"
        ? {
            ...section,
            jobs: [1, 2, 3].flatMap((n) =>
              section.jobs.map((job) => ({ ...job, id: `${job.id}-${n}` })),
            ),
          }
        : section,
    ),
  };
}

async function lock() {
  await fetch("/api/session", { method: "DELETE" });
  // A full reload also drops the resume from memory.
  window.location.reload();
}

export function ResumeViewer({ resume }: { resume: Resume }) {
  const [long, setLong] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const shown = useMemo(() => (long ? withLongContent(resume) : resume), [long, resume]);

  return (
    <>
      <header className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#172a3a] px-4 py-3 text-sm text-white">
        <nav className="flex gap-1" aria-label="ภาษาของ resume">
          {LANGS.map((lang) => (
            <Link
              key={lang}
              href={`/${lang}`}
              aria-current={lang === resume.lang ? "page" : undefined}
              className="rounded-md px-3 py-2 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:font-bold aria-[current=page]:text-[#172a3a]"
            >
              {LANG_NAMES[lang]}
            </Link>
          ))}
        </nav>
        <label className="flex items-center gap-2 py-2">
          <input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} />
          ทดสอบเนื้อหายาว
        </label>
        <span role="status" className="text-white/80">
          {pageCount > 0 ? `${pageCount} หน้า` : "กำลังจัดหน้า…"}
        </span>
        <button
          type="button"
          onClick={lock}
          className="ml-auto rounded-md px-3 py-2 hover:bg-white/10"
        >
          ล็อก
        </button>
        <button
          type="button"
          disabled={pageCount === 0}
          onClick={() => window.print()}
          className="rounded-md bg-white px-4 py-2 font-bold text-[#172a3a] hover:bg-white/90 disabled:opacity-50"
        >
          ส่งออก PDF
        </button>
      </header>
      <main className="p-3 sm:p-6 print:p-0">
        <Paper resume={shown} onPaginated={setPageCount} />
      </main>
    </>
  );
}
