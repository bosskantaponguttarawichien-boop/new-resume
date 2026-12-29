import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { blockPositions } from "./convert";

type Break = { pos: number; margin: number };

const key = new PluginKey<Break[]>("pageBreaks");

/** Pushes the first block of each page down to where that page starts. */
export const pageBreaks = new Plugin<Break[]>({
  key,
  state: {
    init: () => [],
    apply: (tr, breaks) =>
      tr.getMeta(key) ??
      (tr.docChanged
        ? breaks.map(({ pos, margin }) => ({ pos: tr.mapping.map(pos, -1), margin }))
        : breaks),
  },
  props: {
    decorations(state) {
      return DecorationSet.create(
        state.doc,
        key.getState(state)!.flatMap(({ pos, margin }) => {
          const node = state.doc.nodeAt(pos);
          if (!node || node.isText) return [];
          const attrs = { class: "page-first", style: `margin-top: ${margin}px` };
          return [Decoration.node(pos, pos + node.nodeSize, attrs)];
        }),
      );
    },
  },
});

function show(view: EditorView, breaks: Break[]) {
  const current = key.getState(view.state)!;
  if (JSON.stringify(current) === JSON.stringify(breaks)) return;
  view.dispatch(view.state.tr.setMeta(key, breaks).setMeta("addToHistory", false));
}

/**
 * Shows the pages worked out by the paper. `pitch` is the distance from the top of one page
 * to the top of the next, before scaling.
 */
export function applyPages(view: EditorView, pages: number[][], pitch: number) {
  const positions = blockPositions(view.state.doc);
  // The paper has not caught up with the latest change yet.
  if (pages.flat().length !== positions.length) return;
  const starts = pages.slice(1).map((page) => positions[page[0]]);

  // Without the space above it, the first block of a page is less tall. So mark first,
  // measure after, and set the distances last. None of this is painted in between.
  const known = new Map(key.getState(view.state)!.map(({ pos, margin }) => [pos, margin]));
  show(view, starts.map((pos) => ({ pos, margin: known.get(pos) ?? 0 })));

  const scale = view.dom.getBoundingClientRect().width / view.dom.offsetWidth || 1;
  const rect = (index: number) =>
    (view.nodeDOM(positions[index]) as HTMLElement).getBoundingClientRect();
  show(
    view,
    starts.map((pos, i) => {
      const previous = pages[i];
      const used = (rect(previous.at(-1)!).bottom - rect(previous[0]).top) / scale;
      return { pos, margin: Math.max(0, Math.round((pitch - used) * 100) / 100) };
    }),
  );
}
