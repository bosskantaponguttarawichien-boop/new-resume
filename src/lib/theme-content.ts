import { toBlocks, type Block } from "./blocks";
import { isBlank, toRuns, type Resume, type RichText, type Run } from "./resume";

export type ContactKind = "place" | "phone" | "email" | "web";
export type Contact = { kind: ContactKind; text: RichText; index: number };

const plain = (text: RichText) => toRuns(text).map((run) => run.text).join("");

function contactKind(text: string): ContactKind {
  if (/\S@\S/.test(text)) return "email";
  if (/https?:|www\.|\.[a-z]{2,}(\/|$)|linkedin|github/i.test(text)) return "web";
  if (text.replace(/\D/g, "").length >= 8) return "phone";
  return "place";
}

/** The contact line is one text, with its parts kept apart by "|" or a dot. */
export function splitContact(contact: RichText): Contact[] {
  const parts: Run[][] = [[]];
  for (const run of toRuns(contact)) {
    run.text.split(/\s*[|•·\n]\s*/).forEach((text, i) => {
      if (i > 0) parts.push([]);
      if (text) parts.at(-1)!.push({ ...run, text });
    });
  }
  return parts
    .filter((runs) => !isBlank(runs))
    .map((text, index) => ({ kind: contactKind(plain(text).trim()), text, index }));
}

/** "React, Swift (UIKit, SwiftUI)" becomes two items. Null when it is not a list. */
export function splitList(text: RichText): string[] | null {
  if (typeof text !== "string") return null;
  const items = text.split(/\s*,\s*(?![^()]*\))/).filter(Boolean);
  return items.length > 1 ? items : null;
}

export function splitName(name: string): [string, string] {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length > 0 ? [first, rest.join(" ")] : ["", first];
}

/** With more skills than this, one on each line would run on to another page. */
const MAX_LISTED = 14;

export type ThemeContent = {
  resume: Resume;
  contact: Contact[];
  summary: { id: string; heading: string; text: RichText } | null;
  /** Skills and education, beside the longer sections in `main`. */
  side: Block[];
  /** Whether each skill gets a line of its own, below its label. */
  listed: boolean;
  main: Block[];
};

/** Deals the sections of a resume over the two columns that every theme has. */
export function themeContent(resume: Resume): ThemeContent {
  const visible = resume.sections.filter((section) => !section.hidden);
  const summary = visible.find((section) => section.type === "text" && !isBlank(section.text));
  const isSide = ({ type }: { type: string }) => type === "labels" || type === "education";
  const blocks = (sections: Resume["sections"]) => toBlocks({ ...resume, sections }).slice(1);
  const side = blocks(visible.filter(isSide).map((s) => ({ ...s, startOnNewPage: false })));
  const skills = side.flatMap((b) => (b.kind === "bullet" ? (splitList(b.text) ?? [b.text]) : []));
  return {
    resume,
    contact: splitContact(resume.contact),
    summary: summary?.type === "text" ? { id: summary.id, heading: summary.heading, text: summary.text } : null,
    side,
    listed: skills.length <= MAX_LISTED,
    main: blocks(visible.filter((section) => !isSide(section) && section !== summary)),
  };
}
