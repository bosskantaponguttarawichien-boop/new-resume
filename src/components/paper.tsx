"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toBlocks } from "@/lib/blocks";
import { paginate } from "@/lib/paginate";
import type { Resume } from "@/lib/resume";
import { ResumeBlocks } from "./resume-blocks";

/** Lays a resume out on real A4 pages. What is on screen is what gets printed. */
export function Paper({
  resume,
  onPaginated,
}: {
  resume: Resume;
  onPaginated: (pageCount: number) => void;
}) {
  const blocks = useMemo(() => toBlocks(resume), [resume]);
  const [pages, setPages] = useState<number[][]>([]);
  const [frame, setFrame] = useState({ scale: 1, height: 0 });
  const measureRef = useRef<HTMLDivElement>(null);
  const pageHeightRef = useRef<HTMLDivElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const measure = measureRef.current!;
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const elements = measure.querySelectorAll<HTMLElement>("[data-block]");
      // Printing hides this element; keep the pages from before in that case.
      if (elements.length !== blocks.length || measure.offsetWidth === 0) return;
      const next = paginate(
        blocks.map((block, i) => ({
          height: elements[i].getBoundingClientRect().height,
          keepWithNext: block.keepWithNext,
          startOnNewPage: block.startOnNewPage,
        })),
        pageHeightRef.current!.getBoundingClientRect().height,
      );
      setPages(next);
      onPaginated(next.length);
    };

    // Fonts change line breaks, so nothing is measured before they are loaded.
    let observer: ResizeObserver | undefined;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      observer = new ResizeObserver(run);
      observer.observe(measure);
      run();
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [blocks, onPaginated]);

  useEffect(() => {
    const outer = outerRef.current!;
    const stack = stackRef.current!;
    const observer = new ResizeObserver(() => {
      if (window.matchMedia("print").matches || stack.offsetWidth === 0) return;
      setFrame({
        scale: Math.min(1, outer.clientWidth / stack.offsetWidth),
        height: stack.offsetHeight,
      });
    });
    observer.observe(outer);
    observer.observe(stack);
    return () => observer.disconnect();
  }, []);

  const frameStyle = {
    "--scale": frame.scale,
    "--stack-height": `${frame.height}px`,
  } as CSSProperties;

  return (
    <div ref={outerRef}>
      <div className="measure-clip no-print" aria-hidden>
        <div ref={pageHeightRef} className="measure-page-height" />
        <div ref={measureRef} className="measure resume">
          <ResumeBlocks blocks={blocks} />
        </div>
      </div>

      <div className="paper-frame" style={frameStyle}>
        <div ref={stackRef} className="page-stack">
          {pages.map((indexes, i) => (
            <article key={i} className="page resume" data-page={i + 1}>
              {/* Indexes can briefly be stale right after the content changes. */}
              <ResumeBlocks blocks={indexes.flatMap((n) => blocks[n] ?? [])} onPage />
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
