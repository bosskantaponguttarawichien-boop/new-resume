import type { Node } from "@tiptap/pm/model";
import type { JSONContent } from "@tiptap/core";
import {
  fromRuns,
  resumeSchema,
  toRuns,
  type Lang,
  type Resume,
  type RichText,
  type Run,
  type Section,
} from "@/lib/resume";
import { SECTION_TYPES } from "./schema";

/** Stored text may hold line breaks, which paper shows as a space. */
const flat = (text: string) => text.replace(/\s*\n\s*/g, " ");

export const runsToContent = (runs: Run[]): JSONContent[] =>
  runs.map(({ text, bold, href }) => ({
    type: "text",
    text: flat(text),
    marks: [
      ...(bold ? [{ type: "bold" }] : []),
      ...(href ? [{ type: "link", attrs: { href } }] : []),
    ],
  }));

const line = (type: string, text: RichText): JSONContent => ({
  type,
  content: runsToContent(toRuns(text)),
});

const list = (items: RichText[]): JSONContent => ({
  type: "list",
  content: items.map((item) => line("bullet", item)),
});

function sectionContent(section: Section): JSONContent[] {
  switch (section.type) {
    case "text":
      return [line("paragraph", section.text)];
    case "labels":
      // A label is simply bold text in the editor.
      return [
        list(
          section.items.map(({ label, value }) =>
            label ? [{ text: `${label}: `, bold: true }, ...toRuns(value)] : value,
          ),
        ),
      ];
    case "education":
      return section.items.map(({ title, details }) => ({
        type: "education",
        content: [line("educationTitle", title), ...details.map((d) => line("detail", d))],
      }));
    case "experience":
      return section.jobs.map((job) => ({
        type: "job",
        attrs: { id: job.id },
        content: [
          {
            type: "jobHead",
            content: [
              line("role", job.role),
              line("company", job.company),
              ...job.details.map((d) => line("detail", d)),
            ],
          },
          ...job.projects.map((project) => ({
            type: "project",
            attrs: { id: project.id },
            content: [line("projectName", project.name), list(project.bullets)],
          })),
        ],
      }));
  }
}

export function resumeToDoc(resume: Resume): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "header",
        content: [
          line("name", resume.name),
          line("headline", resume.title),
          line("contact", resume.contact),
        ],
      },
      ...resume.sections.map((section) => ({
        type: `${section.type}Section`,
        attrs: {
          id: section.id,
          hidden: section.hidden,
          startOnNewPage: section.startOnNewPage,
        },
        content: [line("heading", section.heading), ...sectionContent(section)],
      })),
    ],
  };
}

const children = (node: Node): Node[] => [...node.children];

function richText(node: Node): RichText {
  return fromRuns(
    children(node).map((child) => {
      const run: Run = { text: child.text! };
      for (const mark of child.marks) {
        if (mark.type.name === "bold") run.bold = true;
        if (mark.type.name === "link") run.href = mark.attrs.href;
      }
      return run;
    }),
  );
}

const details = (nodes: Node[]) => nodes.filter((n) => n.type.name === "detail").map(richText);

/** The reverse of the bold "Label: " above. Other text is kept as it is. */
function labelled(text: RichText) {
  const [first, ...rest] = toRuns(text);
  const label = first?.bold && !first.href ? /^(.*\S): $/.exec(first.text)?.[1] : undefined;
  return label ? { label, value: fromRuns(rest) } : { label: "", value: text };
}

export function docToResume(doc: Node, lang: Lang): Resume {
  // Splitting or pasting can leave an id missing or used twice.
  const used = new Set<string>();
  const uniqueId = (node: Node, fallback: string) => {
    const base: string = node.attrs.id || fallback;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };

  const [header, ...sections] = children(doc);
  const [name, title, contact] = children(header);

  // Parsing puts the keys in a fixed order, so two versions can be compared as text.
  return resumeSchema.parse({
    lang,
    name: name.textContent,
    title: title.textContent,
    contact: richText(contact),
    sections: sections.map((section) => {
      const type = SECTION_TYPES[section.type.name];
      const [heading, ...body] = children(section);
      const base = {
        type,
        id: uniqueId(section, type),
        heading: heading.textContent,
        hidden: section.attrs.hidden,
        startOnNewPage: section.attrs.startOnNewPage,
      };
      switch (type) {
        case "text":
          return { ...base, text: richText(body[0]) };
        case "labels":
          return { ...base, items: children(body[0]).map((item) => labelled(richText(item))) };
        case "education":
          return {
            ...base,
            items: body.map((item) => ({
              title: item.firstChild!.textContent,
              details: details(children(item)),
            })),
          };
        case "experience":
          return {
            ...base,
            jobs: body.map((job) => {
              const [head, ...projects] = children(job);
              return {
                id: uniqueId(job, "job"),
                role: head.child(0).textContent,
                company: head.child(1).textContent,
                details: details(children(head)),
                projects: projects.map((project) => ({
                  id: uniqueId(project, "project"),
                  name: project.child(0).textContent,
                  bullets: children(project.child(1)).map(richText),
                })),
              };
            }),
          };
      }
    }),
  });
}

const ALWAYS = new Set(["header", "heading", "jobHead"]);
const UNLESS_EMPTY = new Set(["paragraph", "bullet", "projectName", "education"]);

/** Where each block of toBlocks() starts in the document, in the same order. */
export function blockPositions(doc: Node): number[] {
  const positions: number[] = [];
  doc.descendants((node, pos) => {
    if (node.attrs.hidden) return false;
    const { name } = node.type;
    const isBlock = ALWAYS.has(name) || (UNLESS_EMPTY.has(name) && node.textContent.trim() !== "");
    if (isBlock) positions.push(pos);
    return !isBlock && !node.isTextblock;
  });
  return positions;
}
