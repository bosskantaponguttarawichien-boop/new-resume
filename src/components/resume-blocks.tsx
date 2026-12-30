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

function Details({ lines, job }: { lines: RichText[]; job?: boolean }) {
  return lines.map((line, i) =>
    isBlank(line) ? null : (
      <p key={i} data-form-field={job ? (i === 0 ? "ช่วงเวลา" : `ผลงาน ${i}`) : `รายละเอียด ${i + 1}`}>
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
          <h1 data-form-field="ชื่อและนามสกุล">{block.name}</h1>
          <p className="headline" data-form-field="ตำแหน่งที่สมัคร">{block.title}</p>
          <p className="contact" data-form-field="ช่องทางติดต่อ">
            <Rich text={block.contact} />
          </p>
        </header>
      );
    case "section":
      return (
        <h2 {...props} className={top}>
          <span data-form-field="ชื่อหัวข้อ">{block.text}</span>
        </h2>
      );
    case "text":
      return (
        <p {...props} data-form-field="เนื้อหา">
          <Rich text={block.text} />
        </p>
      );
    case "job":
      return (
        <div {...props} className={`job ${top}`}>
          <h3 data-form-field="ตำแหน่งงาน">{block.role}</h3>
          <p>
            <strong data-form-field="บริษัท">{block.company}</strong>
          </p>
          <Details lines={block.details} job />
        </div>
      );
    case "project":
      return (
        <h4 data-form-field="ชื่อโปรเจกต์" {...props} className={top}>
          {block.text}
        </h4>
      );
    case "bullet":
      return (
        <li {...props} data-form-field={block.label === undefined ? `รายละเอียดโปรเจกต์ ${Number(block.id.split("/").at(-1)) + 1}` : "ทักษะ / รายละเอียด"}>
          {block.label && <strong><span data-form-field="หมวด">{block.label}</span>: </strong>}
          <span data-form-field={block.label === undefined ? `รายละเอียดโปรเจกต์ ${Number(block.id.split("/").at(-1)) + 1}` : "ทักษะ / รายละเอียด"}><Rich text={block.text} /></span>
        </li>
      );
    case "education":
      return (
        <div {...props}>
          <p>
            <strong data-form-field="วุฒิ / สาขา">{block.title}</strong>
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
