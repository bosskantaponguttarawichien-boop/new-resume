import type { Command } from "@tiptap/pm/state";
import { TextSelection } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";
import { SAFE_HREF, type Run } from "@/lib/resume";
import { clearSelection } from "./commands";
import { runsToContent } from "./convert";

const BLOCK =
  /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FOOTER|H[1-6]|HEADER|LI|MAIN|OL|P|PRE|SECTION|TABLE|TD|TH|TR|UL)$/;
const SKIP = /^(HEAD|META|NOSCRIPT|SCRIPT|STYLE|TEMPLATE|TITLE|O:P)$/;
/** Bullets that Word and PDF files put in the text itself. */
const BULLET = /^\s*(?:[•·▪◦●○■–\-*]|o(?=\s))\s+/;

/** Joins neighbours that look the same, and drops spaces at the ends of the line. */
function tidy(runs: Run[]): Run[] {
  const result: Run[] = [];
  for (const run of runs) {
    let text = run.text.replace(/[\s\u00a0]+/g, " ").replace(/[\u200b\ufeff]/g, "");
    const last = result.at(-1);
    if (!last || last.text.endsWith(" ")) text = text.replace(/^ /, "");
    if (!text) continue;
    if (last && last.bold === run.bold && last.href === run.href) last.text += text;
    else result.push({ ...run, text });
  }
  const last = result.at(-1);
  if (last) last.text = last.text.trimEnd();
  if (last?.text === "") result.pop();
  return result;
}

function toLines(raw: Run[][]) {
  const lines = raw.map(tidy).filter((line) => line.length > 0);
  // A single piece of text may well start with a dash of its own.
  if (lines.length < 2) return lines;
  return lines
    .map(([first, ...rest]) => tidy([{ ...first, text: first.text.replace(BULLET, "") }, ...rest]))
    .filter((line) => line.length > 0);
}

/** Copying " word" out of a sentence should keep the space, which cleaning takes off. */
function keepOuterSpaces(lines: Run[][], text: string) {
  if (lines.length !== 1) return lines;
  const runs = lines[0].map((run) => ({ ...run }));
  if (/^[ \u00a0]/.test(text)) runs[0].text = ` ${runs[0].text}`;
  if (/[ \u00a0]$/.test(text)) runs[runs.length - 1].text += " ";
  return [runs];
}

export function readClipboard(data: DataTransfer): Run[][] {
  const text = data.getData("text/plain");
  const html = data.getData("text/html");
  const lines = html ? linesFromHtml(html) : [];
  return keepOuterSpaces(lines.length > 0 ? lines : linesFromText(text), text);
}

export const linesFromText = (text: string) =>
  toLines(text.split(/\r\n|\r|\n/).map((line) => [{ text: line }]));

/** Keeps only text, bold and safe links from whatever Word or a web page puts out. */
export function linesFromHtml(html: string): Run[][] {
  const lines: Run[][] = [[]];
  const breakLine = () => {
    if (lines.at(-1)!.length > 0) lines.push([]);
  };

  const walk = (node: globalThis.Node, bold: boolean, href: string | undefined) => {
    if (node.nodeType === globalThis.Node.TEXT_NODE) {
      const text = node.nodeValue ?? "";
      const line = lines.at(-1)!;
      if (text.trim() || line.length > 0) {
        line.push({ text, ...(bold && { bold }), ...(href && { href }) });
      }
      return;
    }
    if (!(node instanceof HTMLElement) || SKIP.test(node.tagName)) return;
    if (node.tagName === "BR") return breakLine();
    // Word marks the bullet it draws in front of a list item this way.
    if (/mso-list:\s*ignore/i.test(node.getAttribute("style") ?? "")) return;

    const weight = node.style.fontWeight;
    if (weight) bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
    else if (/^(B|STRONG)$/.test(node.tagName)) bold = true;
    if (node.tagName === "A") {
      const target = node.getAttribute("href") ?? "";
      href = SAFE_HREF.test(target) ? target : undefined;
    }

    const isBlock = BLOCK.test(node.tagName);
    if (isBlock) breakLine();
    node.childNodes.forEach((child) => walk(child, bold, href));
    if (isBlock) breakLine();
  };

  walk(new DOMParser().parseFromString(html, "text/html").body, false, undefined);
  return toLines(lines);
}

/** Pastes several lines as several bullets or details, and as one line anywhere else. */
export const pasteLines =
  (lines: Run[][]): Command =>
  (state, dispatch) => {
    const tr = clearSelection(state.tr);
    const { parent } = tr.selection.$from;
    const { schema } = state;
    const toNodes = (runs: Run[]): Node[] =>
      runsToContent(runs).map((json) => {
        const node = schema.nodeFromJSON(json);
        return node.mark(node.marks.filter((mark) => parent.type.allowsMarkType(mark.type)));
      });

    const repeats = parent.type.name === "bullet" || parent.type.name === "detail";
    const pieces = repeats ? lines : [lines.flatMap((l, i) => (i > 0 ? [{ text: " " }, ...l] : l))];
    pieces.forEach((runs, i) => {
      if (i > 0) tr.split(tr.selection.from);
      const at = tr.selection.from;
      const nodes = toNodes(runs);
      tr.insert(at, nodes);
      const end = at + nodes.reduce((size, node) => size + node.nodeSize, 0);
      tr.setSelection(TextSelection.create(tr.doc, end));
    });
    dispatch?.(tr.scrollIntoView().setMeta("paste", true));
    return true;
  };
