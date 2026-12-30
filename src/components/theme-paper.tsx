"use client";

import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Block } from "@/lib/blocks";
import { paginate } from "@/lib/paginate";
import type { Resume } from "@/lib/resume";
import { themeContent } from "@/lib/theme-content";
import type { ColumnTheme } from "@/lib/themes";
import { PaperFrame } from "./paper-frame";
import { ResumeBlocks } from "./resume-blocks";
import { SideBlocks } from "./side-blocks";
import { themeParts } from "./theme-parts";

type Pages = { side: number[]; main: number[] }[];
const LEAD = "lead";

/** A resume in one of the two-column themes, on as many A4 pages as it needs. */
export function ThemePaper({
  resume,
  theme,
  onPageCount,
  onPick,
  onPickPhoto,
  className: frameClass = "",
}: {
  resume: Resume;
  theme: ColumnTheme;
  onPageCount: (count: number) => void;
  /** Called with the part of the resume that was clicked: a block id, or a header line. */
  onPick?: (part: string, field?: string) => void;
  onPickPhoto: () => void;
  className?: string;
}) {
  const content = useMemo(() => themeContent(resume), [resume]);
  const parts = useMemo(() => themeParts(theme, content), [theme, content]);
  const [pages, setPages] = useState<Pages>([]);
  const measureRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const measure = measureRef.current!;
    let cancelled = false;

    const split = (name: "side" | "main") => {
      const blocks: Pick<Block, "keepWithNext" | "startOnNewPage">[] = content[name];
      const all = parts[name] ? [{}, ...blocks] : blocks;
      const elements = measure.querySelectorAll(`.all .${name} > [data-block], .all .${name} > ul > [data-block]`);
      const room = [...measure.querySelectorAll(`.room .${name}`)].map(
        (e) => e.getBoundingClientRect().height - parseFloat(getComputedStyle(e).paddingTop),
      );
      const measured = all.map((block, i) => ({
        height: elements[i].getBoundingClientRect().height,
        keepWithNext: block.keepWithNext,
        startOnNewPage: block.startOnNewPage,
      }));
      return paginate(measured, room[1], room[0]);
    };

    const run = () => {
      // Printing hides this element; keep the pages from before in that case.
      if (cancelled || measure.offsetWidth === 0) return;
      const side = split("side");
      const main = split("main");
      const count = Math.max(side.length, main.length, 1);
      setPages(
        Array.from({ length: count }, (_, i) => ({ side: side[i] ?? [], main: main[i] ?? [] })),
      );
      onPageCount(count);
    };

    // Laying out the text is what makes the browser ask for the fonts of this theme.
    measure.getBoundingClientRect();
    let observer: ResizeObserver | undefined;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      observer = new ResizeObserver(run);
      measure.querySelectorAll(".all .side, .all .main, .top").forEach((e) => observer!.observe(e));
      run();
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [content, parts, onPageCount]);

  const column = (name: "side" | "main", indexes: number[] | null) => {
    const lead = parts[name];
    const blocks: Block[] = content[name];
    const shift = lead ? 1 : 0;
    const shown = indexes ? indexes.flatMap((n) => blocks[n - shift] ?? []) : blocks;
    const hasLead = lead && (!indexes || indexes[0] === 0);
    const onPage = indexes !== null && !hasLead;
    return (
      <div className={name === "side" && !content.listed ? "side compact" : name}>
        {hasLead && (
          <div className="lead" data-block={LEAD}>
            {lead}
          </div>
        )}
        {name === "side" ? (
          <SideBlocks blocks={shown} listed={content.listed} onPage={onPage} />
        ) : (
          <ResumeBlocks blocks={shown} onPage={onPage} />
        )}
      </div>
    );
  };

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest(".photo")) return onPickPhoto();
    // Links still open, and selecting text to copy is not a click.
    if (target.closest("a") || !window.getSelection()?.isCollapsed) return;
    const part = target.closest<HTMLElement>("[data-edit], [data-block]");
    const name = part?.dataset.edit ?? part?.dataset.block;
    if (name && name !== LEAD) onPick?.(name, target.closest<HTMLElement>("[data-form-field]")?.dataset.formField);
  };

  const className = `page resume theme theme-${theme}`;
  const top = parts.top && <header className="top">{parts.top}</header>;
  const emptyColumns = (
    <div className="columns">
      <div className="side" />
      <div className="main" />
    </div>
  );

  return (
    <>
      <div className="measure-clip no-print" aria-hidden>
        <div ref={measureRef} className="theme-measure">
          <div className={`${className} room`}>
            {top}
            {emptyColumns}
          </div>
          <div className={`${className} room`}>{emptyColumns}</div>
          <div className={`${className} all`}>
            <div className="columns">
              {column("side", null)}
              {column("main", null)}
            </div>
          </div>
        </div>
      </div>

      <PaperFrame
        className={`min-w-0 flex-1 ${onPick ? "theme-pick" : ""} ${frameClass}`}
        onClick={pick}>
        {pages.map((page, i) => (
          <article key={i} className={className} data-page={i + 1}>
            {i === 0 && top}
            <div className="columns">
              {column("side", page.side)}
              {column("main", page.main)}
            </div>
          </article>
        ))}
      </PaperFrame>
    </>
  );
}
