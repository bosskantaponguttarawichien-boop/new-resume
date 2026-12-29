"use client";

import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Block } from "@/lib/blocks";
import { paginate } from "@/lib/paginate";
import type { Resume } from "@/lib/resume";
import {
  splitList,
  splitName,
  themeContent,
  type Contact,
  type ContactKind,
  type ThemeContent,
} from "@/lib/theme-content";
import type { ColumnTheme } from "@/lib/themes";
import { PaperFrame } from "./paper-frame";
import { BlockView, ResumeBlocks, Rich } from "./resume-blocks";

const ICONS: Record<ContactKind, ReactNode> = {
  place: (
    <>
      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z" />
      <circle cx="12" cy="9.500" r="2.500" />
    </>
  ),
  phone: (
    <path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />
  ),
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  web: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
};

function Icon({ kind }: { kind: ContactKind }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      {ICONS[kind]}
    </svg>
  );
}

function Contacts({ items, icons = false }: { items: Contact[]; icons?: boolean }) {
  return (
    <ul className="contacts" data-edit="contact">
      {items.map(({ kind, text }, i) => (
        <li key={i}>
          {icons && (
            <i>
              <Icon kind={kind} />
            </i>
          )}
          <span>
            <Rich text={text} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="page-first">
    <span>{children}</span>
  </h2>
);

function Name({ resume }: { resume: Resume }) {
  const [first, last] = splitName(resume.name);
  return (
    <div className="name">
      <h1 data-edit="name">
        {first && <span className="first">{first} </span>}
        <span className="last">{last}</span>
      </h1>
      <p data-edit="headline">{resume.title}</p>
    </div>
  );
}

/** What each theme puts above the columns, and first in each of them. */
function themeParts(theme: ColumnTheme, { resume, contact, summary }: ThemeContent) {
  const labels = resume.lang === "th" ? ["ติดต่อ", "รูป"] : ["Contact", "Photo"];
  const name = <Name resume={resume} />;
  const photo = <div className="photo" role="img" aria-label={labels[1]} data-label={labels[1]} />;
  const about = summary && (
    <p className="about" data-edit={`${summary.id}/text`}>
      <Rich text={summary.text} />
    </p>
  );
  const aboutSection = summary && (
    <>
      <Heading>{summary.heading}</Heading>
      {about}
    </>
  );
  const contactSection = (icons: boolean) => (
    <>
      <Heading>{labels[0]}</Heading>
      <Contacts items={contact} icons={icons} />
    </>
  );

  switch (theme) {
    case "timeline":
      return {
        top: (
          <>
            {name}
            {photo}
          </>
        ),
        side: contactSection(true),
        main: aboutSection,
      };
    case "classic":
      return {
        top: null,
        side: (
          <>
            {photo}
            {contactSection(true)}
          </>
        ),
        main: (
          <>
            {name}
            {about}
          </>
        ),
      };
    case "block":
      return {
        top: (
          <>
            <div className="card">{about}</div>
            {photo}
            {name}
          </>
        ),
        side: contactSection(false),
        main: null,
      };
    case "capsule": {
      const place = contact.find(({ kind }) => kind === "place");
      return {
        top: (
          <>
            <div>
              <div className="capsule">
                {place && <Icon kind="place" />}
                <p data-edit="contact">{place && <Rich text={place.text} />}</p>
                {photo}
              </div>
              <Contacts items={contact.filter((item) => item !== place)} />
            </div>
            <div>
              {name}
              {about}
            </div>
          </>
        ),
        side: null,
        main: null,
      };
    }
    case "mono":
      return {
        top: (
          <>
            {name}
            <Contacts items={contact} icons />
          </>
        ),
        side: photo,
        main: aboutSection,
      };
    case "tiles":
      return {
        top: (
          <>
            <div className="tiles">
              <b />
              {photo}
              <b />
            </div>
            <div>
              {name}
              {about}
            </div>
          </>
        ),
        side: <Contacts items={contact} />,
        main: null,
      };
  }
}

/** Skills read as a short list under their label in the narrow column. */
function SideBlocks({
  blocks,
  listed,
  onPage,
}: {
  blocks: Block[];
  listed: boolean;
  onPage: boolean;
}) {
  return blocks.map((block, i) => {
    if (block.kind !== "bullet") return <BlockView key={block.id} block={block} first={onPage && i === 0} />;
    if (!listed) {
      return (
        <p key={block.id} data-block={block.id} className="dense">
          {block.label && <strong>{block.label}: </strong>}
          <Rich text={block.text} />
        </p>
      );
    }
    const items = splitList(block.text);
    return (
      <div key={block.id} data-block={block.id} className="skill">
        {block.label && <h3>{block.label}</h3>}
        {items ? (
          <ul>
            {items.map((item, n) => (
              <li key={n}>{item}</li>
            ))}
          </ul>
        ) : (
          <p>
            <Rich text={block.text} />
          </p>
        )}
      </div>
    );
  });
}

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
  onPick?: (part: string) => void;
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
    if (name && name !== LEAD) onPick?.(name);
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
