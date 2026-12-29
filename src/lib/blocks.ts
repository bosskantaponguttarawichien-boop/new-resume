import type { Resume } from "./resume";

type BlockContent =
  | { kind: "header"; name: string; title: string; contact: string }
  | { kind: "section"; text: string }
  | { kind: "text"; text: string }
  | { kind: "job"; role: string; company: string; details: string[] }
  | { kind: "project"; text: string }
  | { kind: "bullet"; label?: string; text: string }
  | { kind: "education"; title: string; details: string[] };

/** The smallest piece of a resume that is never split across two pages. */
export type Block = BlockContent & {
  id: string;
  /** Headings must not be left alone at the bottom of a page. */
  keepWithNext?: boolean;
  startOnNewPage?: boolean;
};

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
        blocks.push({ id: `${id}/text`, kind: "text", text: section.text });
        break;
      case "labels":
        section.items.forEach((item, i) =>
          blocks.push({ id: `${id}/${i}`, kind: "bullet", label: item.label, text: item.value }),
        );
        break;
      case "education":
        section.items.forEach((item, i) =>
          blocks.push({ id: `${id}/${i}`, kind: "education", ...item }),
        );
        break;
      case "experience":
        for (const job of section.jobs) {
          const jobId = `${id}/${job.id}`;
          blocks.push({
            id: jobId,
            kind: "job",
            role: job.role,
            company: job.company,
            details: job.details,
            keepWithNext: job.projects.length > 0,
          });
          for (const project of job.projects) {
            const projectId = `${jobId}/${project.id}`;
            blocks.push({
              id: projectId,
              kind: "project",
              text: project.name,
              keepWithNext: project.bullets.length > 0,
            });
            project.bullets.forEach((text, i) =>
              blocks.push({ id: `${projectId}/${i}`, kind: "bullet", text }),
            );
          }
        }
        break;
    }
  }
  return blocks;
}
