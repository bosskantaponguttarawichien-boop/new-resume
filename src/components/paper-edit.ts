/** An inline editor lives only while focused. Restore the paper's React-owned nodes
 * before committing so pagination and typography can render normally again. */
export function editPaperElement(host: HTMLElement, value: string, label: string, commit: (text: string) => void, position?: ReturnType<typeof focusPaper>) {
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
  let restore: (() => void) | undefined;
  function finish(save: boolean) {
    if (finished) return;
    finished = true;
    window.removeEventListener("pagehide", saveOnExit, true);
    document.removeEventListener("visibilitychange", saveWhenHidden);
    const next = editor.innerText.replace(/\u00a0/g, " ");
    host.replaceChildren(...nodes);
    restore?.();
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
  editor.focus({ preventScroll: true });
  restore = position?.activate(editor);
  const selection = window.getSelection();
  selection?.selectAllChildren(editor);
  selection?.collapseToEnd();
  return editor;
}

/** Temporarily magnify the existing page without changing A4 layout or manual zoom. */
export function focusPaper(host: HTMLElement) {
  const viewport = host.closest<HTMLElement>(".paper-viewport");
  const frame = host.closest<HTMLElement>(".paper-frame");
  const stack = host.closest<HTMLElement>(".page-stack");
  if (!viewport || !frame || !stack) return;

  const startY = window.scrollY;
  const startX = viewport.scrollLeft;
  const scale = stack.getBoundingClientRect().width / stack.offsetWidth;
  const font = parseFloat(getComputedStyle(host).fontSize);
  const header = document.querySelector(".workspace-header");
  const visual = window.visualViewport;

  function align(editor: HTMLElement, resize = false) {
    if (!viewport || !frame || !editor.isConnected) return;
    const viewportRect = viewport.getBoundingClientRect();
    const width = Math.min(viewport.clientWidth, visual?.width ?? window.innerWidth);
    const top = Math.max(header?.getBoundingClientRect().bottom ?? 0, visual?.offsetTop ?? 0);
    const height = Math.max(1, (visual?.offsetTop ?? 0) + (visual?.height ?? window.innerHeight) - top);
    if (!resize) {
      const bounds = editor.getBoundingClientRect();
      const contentWidth = Math.max(1, bounds.width / scale);
      const contentHeight = Math.max(font, bounds.height / scale);
      const fit = Math.min((width - 32) / contentWidth, (height - 32) / contentHeight);
      const readable = Math.max(16 / font, Math.min(20 / font, fit));
      const next = Math.max(scale, Math.min(readable, fit, scale * 2.8, 1.8));
      if (next > scale * 1.01) frame.style.setProperty("--focus-scale", String(next));
    }

    const bounds = editor.getBoundingClientRect();
    viewport.scrollLeft += bounds.left - viewportRect.left - Math.max(12, (width - bounds.width) / 2);
    window.scrollBy(0, bounds.top - top - Math.max(12, (height - bounds.height) * .35));
  }

  return {
    activate(editor: HTMLElement) {
      align(editor);
      const onResize = () => align(editor, true);
      visual?.addEventListener("resize", onResize);
      return () => {
        visual?.removeEventListener("resize", onResize);
        frame.style.removeProperty("--focus-scale");
        viewport.scrollLeft = startX;
        window.scrollTo(window.scrollX, startY);
      };
    },
  };
}
