"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEventHandler, type ReactNode } from "react";

/** Shrinks A4 pages to fit the space there is, after layout, so lines never break differently. */
export function PaperFrame({
  children,
  className = "",
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLDivElement>;
}) {
  const [frame, setFrame] = useState({ scale: 1, height: 0 });
  const outerRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = outerRef.current!;
    const stack = stackRef.current!;
    const observer = new ResizeObserver(() => {
      if (window.matchMedia("print").matches || stack.offsetWidth === 0) return;
      setFrame({
        scale: Math.min(1, outer.clientWidth / stack.offsetWidth),
        height: stack.offsetHeight,
      });
    });
    observer.observe(outer);
    observer.observe(stack);
    return () => observer.disconnect();
  }, []);

  const style = {
    "--fit-scale": frame.scale,
    "--stack-height": `${frame.height}px`,
  } as CSSProperties;

  return (
    <div ref={outerRef} className={`paper-viewport ${className}`} onClick={onClick}>
      <div className="paper-frame" style={style}>
        <div ref={stackRef} className="page-stack">
          {children}
        </div>
      </div>
    </div>
  );
}
