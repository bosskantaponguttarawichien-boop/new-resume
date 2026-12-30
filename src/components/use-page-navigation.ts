"use client";

import { useEffect, useState, type RefObject } from "react";

/** Tracks the first visible A4 page below the sticky header. */
export function usePageNavigation(
  stage: RefObject<HTMLDivElement | null>,
  header: RefObject<HTMLElement | null>,
  enabled: boolean,
  pageCount: number,
  zoom: number,
) {
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!enabled) return;
    let frame = 0;

    const track = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const boundary = header.current?.getBoundingClientRect().bottom ?? 0;
        const sheets = [...(stage.current?.querySelectorAll<HTMLElement>("[data-page]") ?? [])];
        const atBottom = window.scrollY > 0 &&
          window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
        const first = atBottom ? undefined : sheets.find((sheet) => sheet.getBoundingClientRect().bottom > boundary);
        setCurrentPage(Number((first ?? sheets.at(-1))?.dataset.page ?? 1));
      });
    };

    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    };
  }, [enabled, header, pageCount, stage, zoom]);

  function jumpToPage(page: number) {
    const sheet = stage.current?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (!sheet) return;
    const boundary = header.current?.getBoundingClientRect().bottom ?? 0;
    window.scrollBy(0, sheet.getBoundingClientRect().top - boundary);
    setCurrentPage(page);
  }

  return { currentPage, jumpToPage };
}
