import { Fragment, type ReactNode } from "react";
import type { Block } from "@/lib/blocks";
import { isBlank, toRuns, type RichText } from "@/lib/resume";

export function Rich({ text }: { text: RichText }) {
  return toRuns(text).map((run, i) => {
    const content = run.bold ? <strong>{run.text}</strong> : run.text;
    return run.href ? (
      <a key={i} href={run.href} target="_blank" rel="noreferrer">
        {content}
      </a>
    ) : (
      <Fragment key={i}>{content}</Fragment>
    );
  });
}

function Details({ lines }: { lines: RichText[] }) {
  return lines.map((line, i) =>
    isBlank(line) ? null : (
      <p key={i}>
        <Rich text={line} />
      </p>
    ),
  );
}

export function BlockView({ block, first }: { block: Block; first: boolean }) {
  const props = { "data-block": block.id };
  const top = first ? "page-first" : "";

  switch (block.kind) {
    case "header":
      return (
        <header {...props}>
          <button type="button" className="plain-photo" aria-label="ปรับรูปโปรไฟล์" />
          <h1>{block.name}</h1>
          <p className="headline">{block.title}</p>
          <p className="contact">
            <Rich text={block.contact} />
          </p>
        </header>
      );
    case "section":
      return (
        <h2 {...props} className={top}>
          <span>{block.text}</span>
        </h2>
      );
    case "text":
      return (
        <p {...props}>
          <Rich text={block.text} />
        </p>
      );
    case "job":
      return (
        <div {...props} className={`job ${top}`}>
          <h3>{block.role}</h3>
          <p>
            <strong>{block.company}</strong>
          </p>
          <Details lines={block.details} />
        </div>
      );
    case "project":
      return (
        <h4 {...props} className={top}>
          {block.text}
        </h4>
      );
    case "bullet":
      return (
        <li {...props}>
          {block.label && <strong>{block.label}: </strong>}
          <Rich text={block.text} />
        </li>
      );
    case "education":
      return (
        <div {...props}>
          <p>
            <strong>{block.title}</strong>
          </p>
          <Details lines={block.details} />
        </div>
      );
  }
}

/** Renders blocks in order, wrapping each run of bullets in one list. */
export function ResumeBlocks({ blocks, onPage = false }: { blocks: Block[]; onPage?: boolean }) {
  const output: ReactNode[] = [];
  for (let i = 0; i < blocks.length; ) {
    if (blocks[i].kind !== "bullet") {
      output.push(<BlockView key={blocks[i].id} block={blocks[i]} first={onPage && i === 0} />);
      i++;
      continue;
    }
    const start = i;
    while (i < blocks.length && blocks[i].kind === "bullet") i++;
    output.push(
      <ul key={blocks[start].id}>
        {blocks.slice(start, i).map((block) => (
          <BlockView key={block.id} block={block} first={false} />
        ))}
      </ul>,
    );
  }
  return output;
}
