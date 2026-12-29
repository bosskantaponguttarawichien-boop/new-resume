import type { Command, EditorState, Selection, Transaction } from "@tiptap/pm/state";
import { TextSelection } from "@tiptap/pm/state";
import type { Node, NodeType, ResolvedPos } from "@tiptap/pm/model";
import { toBlocks } from "@/lib/blocks";
import type { Resume, SectionType } from "@/lib/resume";
import { blockPositions } from "./convert";

/** Lines that can be repeated: Enter adds one, Backspace joins it with the one before. */
const REPEATABLE = new Set(["bullet", "detail"]);

const newId = () => Math.random().toString(36).slice(2, 10);

/** Puts the cursor in the nearest visible line, looking first in the given direction. */
function selectNear(tr: Transaction, pos: number, direction: 1 | -1) {
  const lines: { start: number; end: number }[] = [];
  tr.doc.descendants((node, start) => {
    if (node.attrs.hidden) return false;
    if (node.isTextblock) lines.push({ start: start + 1, end: start + 1 + node.content.size });
  });
  const after = lines.find((line) => line.end >= pos);
  const before = lines.findLast((line) => line.start <= pos);
  const target = direction > 0 ? (after ?? before) : (before ?? after);
  if (target) {
    const at = Math.min(Math.max(pos, target.start), target.end);
    tr.setSelection(TextSelection.create(tr.doc, at));
  }
  return tr;
}

/** Whether a selection is more than a piece of one line. "Select all" is in no line at all. */
export const crossesLines = ({ $from, $to }: Selection) =>
  !$from.sameParent($to) || !$from.parent.isTextblock;

/** Deletes selected text but keeps the structure: only whole bullets and details go away. */
export function clearSelection(tr: Transaction) {
  const { from, to, $from, $to } = tr.selection;
  if (from === to) return tr;
  if (!crossesLines(tr.selection)) return tr.delete(from, to);
  if (REPEATABLE.has($from.parent.type.name) && $from.node(-1) === $to.node(-1)) {
    return tr.delete(from, to);
  }

  const lines: { node: Node; pos: number }[] = [];
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (node.attrs.hidden) return false;
    if (node.isTextblock) lines.push({ node, pos });
  });
  for (const { node, pos } of lines.reverse()) {
    const start = pos + 1;
    const end = start + node.content.size;
    const whole = from <= start && to >= end;
    // The first line stays, so the cursor has a place to be.
    if (whole && pos + 1 !== $from.start() && REPEATABLE.has(node.type.name)) {
      tr.delete(pos, pos + node.nodeSize);
    } else if (Math.max(from, start) < Math.min(to, end)) {
      tr.delete(Math.max(from, start), Math.min(to, end));
    }
  }
  // "Select all" starts outside of any line.
  return selectNear(tr, from, 1);
}

export const enter: Command = (state, dispatch) => {
  const tr = clearSelection(state.tr);
  const { $from } = tr.selection;
  const { name } = $from.parent.type;
  if (REPEATABLE.has(name)) {
    tr.split($from.pos);
  } else if (name === "company" || name === "educationTitle") {
    const after = $from.after();
    tr.insert(after, state.schema.nodes.detail.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  } else {
    selectNear(tr, $from.after() + 1, 1);
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Backspace (-1) and Delete (1). The browser deletes characters; this handles the edges. */
export const deleteAtEdge =
  (direction: 1 | -1): Command =>
  (state, dispatch) => {
    const { empty, $from } = state.selection;
    if (!empty) {
      dispatch?.(clearSelection(state.tr).scrollIntoView());
      return true;
    }
    const { parent, parentOffset } = $from;
    if (parentOffset !== (direction < 0 ? 0 : parent.content.size)) return false;
    if (!REPEATABLE.has(parent.type.name)) return true;

    const container = $from.node(-1);
    const neighbour = container.maybeChild($from.index(-1) + direction);
    const edge = direction < 0 ? $from.before() : $from.after();
    const { tr } = state;
    if (neighbour?.type === parent.type) {
      tr.join(edge);
    } else if (parent.content.size === 0) {
      tr.delete($from.before(), $from.after());
      selectNear(tr, $from.before(), direction);
    } else {
      return true;
    }
    dispatch?.(tr.scrollIntoView());
    return true;
  };

/** The parts of a resume that can be moved, deleted and added around the cursor. */
export type Part = "section" | "job" | "project" | "education" | "bullet" | "detail";

const partOf = (type: NodeType): Part | null => {
  if (type.name.endsWith("Section")) return "section";
  return ["job", "project", "education", "bullet", "detail"].includes(type.name)
    ? (type.name as Part)
    : null;
};

/** The parts around the cursor, from the section down to the line. */
export function partsAt({ selection }: EditorState): { part: Part; pos: number; node: Node }[] {
  const { $from } = selection;
  const parts = [];
  for (let depth = 1; depth <= $from.depth; depth++) {
    const node = $from.node(depth);
    const part = partOf(node.type);
    if (part) parts.push({ part, pos: $from.before(depth), node });
  }
  return parts;
}

/** The part next to the one at `pos` it can trade places with. */
function neighbour($pos: ResolvedPos, direction: 1 | -1) {
  const node = $pos.nodeAfter;
  const other = $pos.parent.maybeChild($pos.index() + direction);
  return node && other && partOf(node.type) === partOf(other.type) ? { node, other } : null;
}

export const move =
  (pos: number, direction: 1 | -1): Command =>
  (state, dispatch) => {
    const found = neighbour(state.doc.resolve(pos), direction);
    if (!found) return false;
    const { node, other } = found;
    const start = direction < 0 ? pos - other.nodeSize : pos;
    const end = start + node.nodeSize + other.nodeSize;
    const target = direction < 0 ? start : start + other.nodeSize;
    if (dispatch) {
      const offset = state.selection.from - pos;
      const tr = state.tr.replaceWith(start, end, direction < 0 ? [node, other] : [other, node]);
      if (offset > 0 && offset < node.nodeSize) {
        tr.setSelection(TextSelection.create(tr.doc, target + offset));
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

export const remove =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos)!;
    dispatch?.(selectNear(state.tr.delete(pos, pos + node.nodeSize), pos, 1).scrollIntoView());
    return true;
  };

export const setSectionAttr =
  (pos: number, name: "hidden" | "startOnNewPage", value: boolean): Command =>
  (state, dispatch) => {
    const tr = state.tr.setNodeAttribute(pos, name, value);
    // Typing must never go to a section that cannot be seen.
    const end = pos + tr.doc.nodeAt(pos)!.nodeSize;
    if (name === "hidden" && value && tr.selection.from < end && tr.selection.to > pos) {
      selectNear(tr, pos, -1);
    }
    dispatch?.(tr);
    return true;
  };

/** Adds an empty part at a position, with the cursor in it. */
const insert =
  (pos: number, node: Node): Command =>
  (state, dispatch) => {
    const tr = state.tr.insert(pos, node);
    dispatch?.(selectNear(tr, pos + 1, 1).scrollIntoView());
    return true;
  };

export const addSection =
  (type: SectionType): Command =>
  (state, dispatch) => {
    const { schema, doc } = state;
    const current = partsAt(state).find(({ part }) => part === "section");
    const pos = current ? current.pos + current.node.nodeSize : doc.content.size;
    const { nodes } = schema;
    const body = {
      text: () => nodes.paragraph.create(),
      labels: () => nodes.list.create(null, nodes.bullet.create()),
      experience: () => newPart(state, "job"),
      education: () => newPart(state, "education"),
    }[type]();
    const section = nodes[`${type}Section`].create({ id: newId() }, [nodes.heading.create(), body]);
    return insert(pos, section)(state, dispatch);
  };

function newPart({ schema: { nodes } }: EditorState, part: Exclude<Part, "section">): Node {
  if (part === "project") {
    const list = nodes.list.create(null, nodes.bullet.create());
    return nodes.project.create({ id: newId() }, [nodes.projectName.create(), list]);
  }
  return nodes[part].createAndFill(part === "job" ? { id: newId() } : null)!;
}

/** Where a new part of this kind goes: after the current one, or else at the end. */
function insertPosition(state: EditorState, part: Exclude<Part, "section">): number | null {
  const parts = partsAt(state);
  const current = parts.findLast((p) => p.part === part);
  if (current) return current.pos + current.node.nodeSize;
  for (const { node, pos } of parts.reverse()) {
    const end = pos + node.nodeSize - 1;
    if (part === "job" && node.type.name === "experienceSection") return end;
    if (part === "education" && node.type.name === "educationSection") return end;
    if (part === "project" && node.type.name === "job") return end;
    // Just inside the end of the list, which is the last thing in both.
    if (part === "bullet" && (node.type.name === "project" || node.type.name === "labelsSection")) {
      return end - 1;
    }
    if (part === "detail" && node.type.name === "education") return end;
    if (part === "detail" && node.type.name === "job") return pos + 1 + node.firstChild!.nodeSize - 1;
  }
  return null;
}

export const add =
  (part: Exclude<Part, "section">): Command =>
  (state, dispatch) => {
    const pos = insertPosition(state, part);
    return pos !== null && insert(pos, newPart(state, part))(state, dispatch);
  };

const HEADER_LINES = ["name", "headline", "contact"];

/** Puts the cursor at the end of the first line of a block, or in a line of the header. */
export function cursorIn(part: string, resume: Resume): Command {
  return (state, dispatch) => {
    const { doc } = state;
    let pos: number | undefined;
    const line = HEADER_LINES.indexOf(part);
    if (line >= 0) {
      pos = 1;
      for (let i = 0; i < line; i++) pos += doc.firstChild!.child(i).nodeSize;
    } else {
      pos = blockPositions(doc)[toBlocks(resume).findIndex((block) => block.id === part)];
    }
    if (pos === undefined) return false;
    let node = doc.nodeAt(pos)!;
    while (!node.isTextblock && node.firstChild) {
      node = node.firstChild;
      pos++;
    }
    const end = pos + 1 + node.content.size;
    dispatch?.(state.tr.setSelection(TextSelection.create(doc, end)).scrollIntoView());
    return true;
  };
}
