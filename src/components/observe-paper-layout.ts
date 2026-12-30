/** Measures paper when its fonts are ready and again when the measuring copy resizes. */
export function observePaperLayout(
  elements: Iterable<Element>,
  measure: () => void,
  waitForFonts = false,
) {
  let cancelled = false;
  let observer: ResizeObserver | undefined;

  function start() {
    if (cancelled) return;
    observer = new ResizeObserver(() => {
      if (!cancelled) measure();
    });
    for (const element of elements) observer.observe(element);
    measure();
  }

  if (waitForFonts || document.fonts.status !== "loaded") {
    void document.fonts.ready.then(start);
  } else {
    // Avoid a frame with stale pages while typing with the fonts already loaded.
    start();
  }

  return () => {
    cancelled = true;
    observer?.disconnect();
  };
}
