import { Mark, mergeAttributes, Node, type NodeConfig } from "@tiptap/core";
import { SAFE_HREF, type SectionType } from "@/lib/resume";

/*
 * The document is one tree with the fixed shape of a resume. All pages share it, so the
 * cursor and undo keep working when text moves to another page.
 * The HTML must match resume-blocks.tsx, or lines would break differently on paper.
 */

type Html = [string, ...unknown[]];

/** A line of text. Rich ones allow bold and links. */
const line = (name: string, html: Html, rich = false, config: Partial<NodeConfig> = {}) =>
  Node.create({
    name,
    content: "text*",
    marks: rich ? "bold link" : "",
    isolating: true,
    renderHTML: () => html as [string, ...unknown[]],
    ...config,
  });

const group = (name: string, content: string, html: Html) =>
  Node.create({
    name,
    content,
    isolating: true,
    addAttributes: () => ({ id: { default: null, rendered: false } }),
    renderHTML: () => html as [string, ...unknown[]],
  });

export const SECTION_TYPES: Record<string, SectionType> = {
  textSection: "text",
  labelsSection: "labels",
  experienceSection: "experience",
  educationSection: "education",
};

const section = (name: string, content: string) =>
  Node.create({
    name,
    group: "section",
    content: `heading ${content}`,
    isolating: true,
    addAttributes: () => ({
      id: { default: null, rendered: false },
      startOnNewPage: { default: false, rendered: false },
      hidden: {
        default: false,
        renderHTML: ({ hidden }) => (hidden ? { hidden: "" } : {}),
      },
    }),
    renderHTML: ({ HTMLAttributes }) => ["section", HTMLAttributes, 0],
  });

const Bold = Mark.create({
  name: "bold",
  parseHTML: () => [{ tag: "strong" }, { tag: "b" }],
  renderHTML: () => ["strong", 0],
});

const Link = Mark.create({
  name: "link",
  // Text typed right after a link is not part of it.
  inclusive: false,
  addAttributes: () => ({ href: { default: "" } }),
  parseHTML: () => [
    { tag: "a[href]", getAttrs: (a) => SAFE_HREF.test(a.getAttribute("href") ?? "") && null },
  ],
  renderHTML: ({ HTMLAttributes }) => [
    "a",
    mergeAttributes(HTMLAttributes, { target: "_blank", rel: "noreferrer" }),
    0,
  ],
});

export const schemaExtensions = [
  Node.create({ name: "doc", topNode: true, content: "header section*" }),
  Node.create({ name: "text" }),
  Node.create({
    name: "header",
    content: "name headline contact",
    isolating: true,
    renderHTML: () => ["header", 0],
  }),
  line("name", ["h1", 0]),
  line("headline", ["p", { class: "headline" }, 0]),
  line("contact", ["p", { class: "contact" }, 0], true),

  section("textSection", "paragraph"),
  section("labelsSection", "list"),
  section("experienceSection", "job*"),
  section("educationSection", "education*"),

  line("heading", ["h2", ["span", 0]]),
  line("paragraph", ["p", 0], true),
  Node.create({ name: "list", content: "bullet*", isolating: true, renderHTML: () => ["ul", 0] }),
  line("bullet", ["li", 0], true, { isolating: false }),
  line("detail", ["p", 0], true, { isolating: false }),

  group("job", "jobHead project*", ["div", 0]),
  Node.create({
    name: "jobHead",
    content: "role company detail*",
    renderHTML: () => ["div", { class: "job" }, 0],
  }),
  line("role", ["h3", 0]),
  line("company", ["p", ["strong", 0]]),
  group("project", "projectName list", ["div", 0]),
  line("projectName", ["h4", 0]),

  Node.create({
    name: "education",
    content: "educationTitle detail*",
    isolating: true,
    renderHTML: () => ["div", 0],
  }),
  line("educationTitle", ["p", ["strong", 0]]),
  Bold,
  Link,
];

export const PLACEHOLDERS: Record<string, string> = {
  name: "ชื่อ นามสกุล",
  headline: "ตำแหน่ง",
  contact: "ช่องทางติดต่อ",
  heading: "ชื่อหัวข้อ",
  paragraph: "ข้อความ",
  bullet: "รายการ",
  detail: "รายละเอียด",
  role: "ตำแหน่งงาน",
  company: "บริษัท",
  projectName: "ชื่อโปรเจกต์",
  educationTitle: "วุฒิและสาขา",
};
