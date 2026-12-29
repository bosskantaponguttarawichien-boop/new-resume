import { Extension } from "@tiptap/core";
import { toggleMark } from "@tiptap/pm/commands";
import { Plugin, type Command } from "@tiptap/pm/state";
import { clearSelection, crossesLines, deleteAtEdge, enter } from "./commands";
import { pageBreaks } from "./page-breaks";
import { pasteLines, readClipboard } from "./paste";

/** Keys, typing and pasting that never break the structure of the resume. */
export const Behavior = Extension.create({
  name: "behavior",
  priority: 1000,

  addKeyboardShortcuts() {
    const run = (command: Command) => () => {
      const { state, view } = this.editor;
      return command(state, view.dispatch);
    };
    const backspace = run(deleteAtEdge(-1));
    const del = run(deleteAtEdge(1));
    const bold = () => {
      run(toggleMark(this.editor.schema.marks.bold))();
      return true;
    };
    return {
      Enter: run(enter),
      "Shift-Enter": run(enter),
      "Mod-Enter": run(enter),
      Backspace: backspace,
      "Shift-Backspace": backspace,
      "Mod-Backspace": backspace,
      "Alt-Backspace": backspace,
      "Ctrl-h": backspace,
      Delete: del,
      "Mod-Delete": del,
      "Alt-Delete": del,
      "Ctrl-d": del,
      "Mod-b": bold,
    };
  },

  addProseMirrorPlugins() {
    return [
      pageBreaks,
      new Plugin({
        props: {
          handleTextInput(view, _from, _to, text) {
            if (!crossesLines(view.state.selection)) return false;
            view.dispatch(clearSelection(view.state.tr).insertText(text).scrollIntoView());
            return true;
          },
          handlePaste(view, event) {
            const lines = event.clipboardData ? readClipboard(event.clipboardData) : [];
            if (lines.length > 0) pasteLines(lines)(view.state, view.dispatch);
            return true;
          },
          // Dropping text could land anywhere in the structure.
          handleDrop: () => true,
          handleDOMEvents: {
            dragstart: (_view, event) => {
              event.preventDefault();
              return true;
            },
            cut(view, event) {
              if (!crossesLines(view.state.selection) || !event.clipboardData) return false;
              event.preventDefault();
              const { dom, text } = view.serializeForClipboard(view.state.selection.content());
              event.clipboardData.setData("text/html", dom.innerHTML);
              event.clipboardData.setData("text/plain", text);
              view.dispatch(clearSelection(view.state.tr).scrollIntoView());
              return true;
            },
            compositionstart(view) {
              if (crossesLines(view.state.selection)) view.dispatch(clearSelection(view.state.tr));
              return false;
            },
          },
        },
      }),
    ];
  },
});
