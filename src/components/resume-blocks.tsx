import type { ReactNode } from "react";
import type { Block } from "@/lib/blocks";

function BlockView({ block, first }: { block: Block; first: boolean }) {
  const props = { "data-block": block.id };
  const top = first ? "page-first" : "";

  switch (block.kind) {
    case "header":
      return (
        <header {...props}>
          <h1>{block.name}</h1>
          <p className="headline">{block.title}</p>
          <p className="contact">{block.contact}</p>
        </header>
      );
    case "section":
      return (
        <h2 {...props} className={top}>
          <span>{block.text}</span>
        </h2>
      );
    case "text":
      return <p {...props}>{block.text}</p>;
    case "job":
      return (
        <div {...props} className={`job ${top}`}>
          <h3>{block.role}</h3>
          <p>
            <strong>{block.company}</strong>
          </p>
          {block.details.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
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
          {block.text}
        </li>
      );
    case "education":
      return (
        <div {...props}>
          <p>
            <strong>{block.title}</strong>
          </p>
          {block.details.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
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
