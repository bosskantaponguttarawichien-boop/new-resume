import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection, type Command } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { clearSelection, deleteAtEdge, enter, move, remove, setSectionAttr } from "@/editor/commands";
import { blockPositions, docToResume, resumeToDoc } from "@/editor/convert";
import { linesFromText, pasteLines } from "@/editor/paste";
import { schemaExtensions } from "@/editor/schema";
import { toBlocks } from "@/lib/blocks";
import { resumeSchema, type Resume } from "@/lib/resume";
import en from "../../samples/resume-en.json";
import th from "../../samples/resume-th.json";

const schema = getSchema(schemaExtensions);
const toDoc = (resume: Resume) => {
  const doc = schema.nodeFromJSON(resumeToDoc(resume));
  doc.check();
  return doc;
};
const sample = resumeSchema.parse(en);

function posOf(doc: Node, text: string) {
  let found = -1;
  doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text!.includes(text)) found = pos + node.text!.indexOf(text);
  });
  if (found < 0) throw new Error(`${text} not found`);
  return found;
}

/** Runs commands with the selection from the start of one text to the end of another. */
function edit(from: string, to: string | null, ...commands: Command[]) {
  const doc = toDoc(sample);
  let state = EditorState.create({ doc });
  const start = posOf(doc, from);
  const end = to === null ? start : posOf(doc, to) + to.length;
  state = state.apply(state.tr.setSelection(TextSelection.create(doc, start, end)));
  for (const command of commands) command(state, (tr) => (state = state.apply(tr)));
  state.doc.check();
  return { state, resume: docToResume(state.doc, "en") };
}

const experience = (resume: Resume) => {
  const section = resume.sections.find((s) => s.type === "experience");
  if (section?.type !== "experience") throw new Error("no experience");
  return section.jobs;
};

describe("conversion", () => {
  it.each([th, en])("keeps a resume exactly as it is", (json) => {
    const resume = resumeSchema.parse(json);
    expect(docToResume(toDoc(resume), resume.lang)).toEqual(resume);
  });

  it("keeps bold and links", () => {
    const text = [{ text: "See " }, { text: "this", bold: true as const, href: "https://example.com" }];
    const resume = resumeSchema.parse({ ...sample, contact: text });
    expect(docToResume(toDoc(resume), "en").contact).toEqual(text);
  });

  it("refuses links that could run code", () => {
    const contact = [{ text: "x", href: "javascript:alert(1)" }];
    expect(resumeSchema.safeParse({ ...sample, contact }).success).toBe(false);
  });

  it("finds the same blocks in the editor as on paper, also with empty and hidden parts", () => {
    const resume = structuredClone(sample);
    const jobs = experience(resume);
    jobs[0].projects[0].bullets[1] = "";
    jobs[0].projects[1].name = " ";
    jobs[1].projects = [{ id: "empty", name: "", bullets: [""] }];
    resume.sections[0].hidden = true;
    const doc = toDoc(resume);
    const texts = blockPositions(doc).map((pos) => doc.nodeAt(pos)!.type.name);
    const names: Record<string, string> = {
      section: "heading", text: "paragraph", job: "jobHead", project: "projectName",
    };
    expect(texts).toEqual(toBlocks(resume).map(({ kind }) => names[kind] ?? kind));
  });
});

describe("editing", () => {
  it("splits a bullet with Enter and joins it again with Backspace", () => {
    const bullets = (r: Resume) => experience(r)[0].projects[0].bullets;
    const split = edit("duplicate", null, enter);
    expect(bullets(split.resume).slice(1, 3)).toEqual(["Fixed ", "duplicate payments, cutting complaints by 40%"]);
    expect(edit("duplicate", null, enter, deleteAtEdge(-1)).resume).toEqual(sample);
  });

  it("does not merge different kinds of lines", () => {
    expect(edit("Online Store", null, deleteAtEdge(-1)).resume).toEqual(sample);
    expect(edit("Built an app", null, deleteAtEdge(-1)).resume).toEqual(sample);
  });

  it("goes to the next line with Enter in a heading", () => {
    const { state, resume } = edit("Work Exp", null, enter);
    expect(resume).toEqual(sample);
    expect(state.selection.$from.parent.textContent).toBe("Senior Software Engineer");
  });

  it("deletes across the structure without breaking it", () => {
    const { resume } = edit("Store App", "Designed", (state, dispatch) => {
      dispatch?.(clearSelection(state.tr));
      return true;
    });
    const [store, ops] = experience(resume)[0].projects;
    expect(store).toMatchObject({ name: "Online ", bullets: [] });
    expect(ops.name).toBe("");
    expect(ops.bullets[0]).toBe(" an order system connected to 3 warehouses");
  });

  it("does not delete what is hidden", () => {
    const { resume } = edit("Somchai", null, (state, dispatch) => {
      let next = state.apply(state.tr);
      const skills = next.doc.resolve(posOf(next.doc, "Skills")).before(1);
      setSectionAttr(skills, "hidden", true)(next, (tr) => (next = next.apply(tr)));
      const end = next.doc.content.size - 3;
      next = next.apply(next.tr.setSelection(TextSelection.create(next.doc, 2, end)));
      const tr = clearSelection(next.tr);
      dispatch?.(state.tr.replaceWith(0, state.doc.content.size, tr.doc.content));
      return true;
    });
    expect(resume.name).toBe("");
    expect(resume.sections[1]).toEqual({ ...sample.sections[1], hidden: true });
  });

  it("moves and removes jobs", () => {
    const jobPos = (text: string) => {
      const doc = toDoc(sample);
      return doc.resolve(posOf(doc, text)).before(2);
    };
    const moved = edit("Web Developer", null, move(jobPos("Web Developer"), -1));
    expect(experience(moved.resume).map((j) => j.id)).toEqual(["demo", "acme"]);
    expect(moved.state.selection.$from.parent.textContent).toBe("Web Developer");
    const removed = edit("Web Developer", null, remove(jobPos("Web Developer")));
    expect(experience(removed.resume).map((j) => j.id)).toEqual(["acme"]);
  });
});

describe("pasting", () => {
  it("turns lines into bullets, and drops the bullet characters", () => {
    const lines = linesFromText("• One\r\n\r\n•\tTwo  words\n- Three");
    const { resume } = edit("Built an app", "people a month", pasteLines(lines));
    expect(experience(resume)[0].projects[0].bullets.slice(0, 4)).toEqual([
      "One", "Two words", "Three", "Fixed duplicate payments, cutting complaints by 40%",
    ]);
  });

  it("puts lines in one line where there can only be one, without formatting", () => {
    const lines = [[{ text: "Online", bold: true as const }], [{ text: "Shop" }]];
    const { resume } = edit("Online Store App", "Online Store App", pasteLines(lines));
    expect(experience(resume)[0].projects[0].name).toBe("Online Shop");
  });
});
