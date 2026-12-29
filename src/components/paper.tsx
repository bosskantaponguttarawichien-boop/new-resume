"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { toBlocks } from "@/lib/blocks";
import { paginate } from "@/lib/paginate";
import type { Resume } from "@/lib/resume";
import { PaperFrame } from "./paper-frame";
import { ResumeBlocks } from "./resume-blocks";

/** Lays a resume out on real A4 pages. What is on screen is what gets printed. */
export function Paper({
  resume,
  pages,
  onPaginated,
  show,
}: {
  resume: Resume;
  /** The block indexes of each page, as last given to onPaginated. */
  pages: number[][];
  onPaginated: (pages: number[][]) => void;
  /**
   * "print" leaves the screen to the editor, which shows the same pages. "never" only works
   * out those pages, when another theme is printed.
   */
  show: "always" | "print" | "never";
}) {
  const blocks = useMemo(() => toBlocks(resume), [resume]);
  const measureRef = useRef<HTMLDivElement>(null);
  const pageHeightRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const measure = measureRef.current!;
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const elements = measure.querySelectorAll<HTMLElement>("[data-block]");
      // Printing hides this element; keep the pages from before in that case.
      if (elements.length !== blocks.length || measure.offsetWidth === 0) return;
      onPaginated(
        paginate(
          blocks.map((block, i) => ({
            height: elements[i].getBoundingClientRect().height,
            keepWithNext: block.keepWithNext,
            startOnNewPage: block.startOnNewPage,
          })),
          pageHeightRef.current!.getBoundingClientRect().height,
        ),
      );
    };

    // Fonts change line breaks, so nothing is measured before they are loaded.
    let observer: ResizeObserver | undefined;
    const start = () => {
      if (cancelled) return;
      observer = new ResizeObserver(run);
      observer.observe(measure);
      run();
    };
    // Without waiting when possible, so typing never shows a frame with the old pages.
    if (document.fonts.status === "loaded") start();
    else document.fonts.ready.then(start);
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [blocks, onPaginated]);

  return (
    <>
      <div className="measure-clip no-print" aria-hidden>
        <div ref={pageHeightRef} className="measure-page-height" />
        <div ref={measureRef} className="measure resume">
          <ResumeBlocks blocks={blocks} />
        </div>
      </div>

      {show !== "never" && (
        <PaperFrame className={show === "print" ? "print-only" : "min-w-0 flex-1"}>
          {pages.map((indexes, i) => (
            <article key={i} className="page resume" data-page={i + 1}>
              {/* Indexes can briefly be stale right after the content changes. */}
              <ResumeBlocks blocks={indexes.flatMap((n) => blocks[n] ?? [])} onPage />
            </article>
          ))}
        </PaperFrame>
      )}
    </>
  );
}
