/** An inline editor lives only while focused. Restore the paper's React-owned nodes
 * before committing so pagination and typography can render normally again. */
export function editPaperElement(host: HTMLElement, value: string, label: string, commit: (text: string) => void) {
  const nodes = [...host.childNodes];
  const editor = document.createElement("span");
  editor.className = "paper-inline-editor";
  editor.contentEditable = "plaintext-only";
  editor.setAttribute("enterkeyhint", "done");
  editor.setAttribute("role", "textbox");
  editor.setAttribute("aria-label", label);
  editor.textContent = value;
  host.replaceChildren(editor);
  let finished = false;
  function finish(save: boolean) {
    if (finished) return;
    finished = true;
    window.removeEventListener("pagehide", saveOnExit, true);
    document.removeEventListener("visibilitychange", saveWhenHidden);
    const next = editor.innerText.replace(/\u00a0/g, " ");
    host.replaceChildren(...nodes);
    if (save && next !== value) commit(next);
  }
  const saveOnExit = () => finish(true);
  const saveWhenHidden = () => {
    if (document.hidden) finish(true);
  };
  document.addEventListener("visibilitychange", saveWhenHidden);
  window.addEventListener("pagehide", saveOnExit, { capture: true, once: true });
  editor.addEventListener("blur", () => finish(true), { once: true });
  editor.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      finish(true);
      return;
    }
    if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
      event.preventDefault();
      finish(event.key !== "Escape");
    }
  });
  editor.focus();
  const selection = window.getSelection();
  selection?.selectAllChildren(editor);
  selection?.collapseToEnd();
  return editor;
}
