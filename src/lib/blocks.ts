import { isBlank, type Resume, type RichText } from "./resume";

type BlockContent =
  | { kind: "header"; name: string; title: string; contact: RichText }
  | { kind: "section"; text: string }
  | { kind: "text"; text: RichText }
  | { kind: "job"; role: string; company: string; details: RichText[] }
  | { kind: "project"; text: string }
  | { kind: "bullet"; label?: string; text: RichText }
  | { kind: "education"; title: string; details: RichText[] };

/** The smallest piece of a resume that is never split across two pages. */
export type Block = BlockContent & {
  id: string;
  /** Headings must not be left alone at the bottom of a page. */
  keepWithNext?: boolean;
  startOnNewPage?: boolean;
};

/** Fields left empty in the editor take no space on paper, so they get no block. */
export function toBlocks(resume: Resume): Block[] {
  const { name, title, contact } = resume;
  const blocks: Block[] = [{ id: "header", kind: "header", name, title, contact }];

  for (const section of resume.sections) {
    if (section.hidden) continue;
    const { id } = section;
    blocks.push({
      id,
      kind: "section",
      text: section.heading,
      keepWithNext: true,
      startOnNewPage: section.startOnNewPage,
    });

    switch (section.type) {
      case "text":
        if (!isBlank(section.text)) {
          blocks.push({ id: `${id}/text`, kind: "text", text: section.text });
        }
        break;
      case "labels":
        section.items.forEach(({ label, value }, i) => {
          if (isBlank(label) && isBlank(value)) return;
          blocks.push({ id: `${id}/${i}`, kind: "bullet", label, text: value });
        });
        break;
      case "education":
        section.items.forEach(({ title, details }, i) => {
          if (isBlank(title) && details.every(isBlank)) return;
          blocks.push({ id: `${id}/${i}`, kind: "education", title, details });
        });
        break;
      case "experience":
        for (const job of section.jobs) {
          const jobId = `${id}/${job.id}`;
          const heading: Block = {
            id: jobId,
            kind: "job",
            role: job.role,
            company: job.company,
            details: job.details,
          };
          blocks.push(heading);
          for (const project of job.projects) {
            const projectId = `${jobId}/${project.id}`;
            const bullets = project.bullets.flatMap((text, i): Block[] =>
              isBlank(text) ? [] : [{ id: `${projectId}/${i}`, kind: "bullet", text }],
            );
            if (!isBlank(project.name)) {
              const keepWithNext = bullets.length > 0;
              blocks.push({ id: projectId, kind: "project", text: project.name, keepWithNext });
            }
            blocks.push(...bullets);
          }
          heading.keepWithNext = blocks.at(-1) !== heading;
        }
        break;
    }
  }
  return blocks;
}
