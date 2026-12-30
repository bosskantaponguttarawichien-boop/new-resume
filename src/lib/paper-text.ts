import { replaceText } from "./builder";
import { fromRuns, toRuns, type Resume, type RichText, type Section } from "./resume";
import { splitContact } from "./theme-content";

type PaperField = { value: RichText; write: (text: string) => Resume };

function setAt<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, i) => i === index ? value : item);
}

/** Resolve a rendered block back to the exact field in the stored resume. */
export function paperField(resume: Resume, block: string, label?: string): PaperField | undefined {
  if (block === "name" || label === "ชื่อและนามสกุล") {
    return { value: resume.name, write: (name) => ({ ...resume, name }) };
  }
  if (block === "headline" || label === "ตำแหน่งที่สมัคร") {
    return { value: resume.title, write: (title) => ({ ...resume, title }) };
  }
  if (block.startsWith("contact/")) {
    const parts = splitContact(resume.contact);
    const index = Number(block.slice("contact/".length));
    const item = parts[index];
    if (!item) return;
    return {
      value: item.text,
      write: (text) => ({
        ...resume,
        contact: fromRuns(parts.flatMap((part, i) => [
          ...(i ? [{ text: " | " }] : []),
          ...toRuns(i === index ? replaceText(part.text, text) : part.text),
        ])),
      }),
    };
  }

  if (label === "ช่องทางติดต่อ") {
    return { value: resume.contact, write: (text) => ({ ...resume, contact: replaceText(resume.contact, text) }) };
  }

  const sections = resume.sections;
  const index = sections.findIndex(({ id }) => block === id || block.startsWith(id + "/"));
  if (index < 0) return;
  const section = sections[index];
  const field = (value: RichText, change: (text: string) => Section): PaperField => ({
    value,
    write: (text) => ({ ...resume, sections: setAt(sections, index, change(text)) }),
  });
  if (block === section.id) return field(section.heading, (heading) => ({ ...section, heading }));
  if (section.type === "text") {
    return field(section.text, (text) => ({ ...section, text: replaceText(section.text, text) }));
  }
  const itemIndex = Number(block.slice(section.id.length + 1));
  if (section.type === "labels") {
    const item = section.items[itemIndex];
    if (!item) return;
    const update = (next: typeof item) => ({ ...section, items: setAt(section.items, itemIndex, next) });
    return label === "หมวด"
      ? field(item.label, (label) => update({ ...item, label }))
      : field(item.value, (text) => update({ ...item, value: replaceText(item.value, text) }));
  }
  const updateLine = (lines: RichText[], i: number, text: string) => setAt(lines, i, replaceText(lines[i], text));
  if (section.type === "education") {
    const item = section.items[itemIndex];
    if (!item) return;
    const update = (next: typeof item) => ({ ...section, items: setAt(section.items, itemIndex, next) });
    const line = Number(label?.split(" ").at(-1)) - 1;
    return item.details[line] !== undefined
      ? field(item.details[line], (text) => update({ ...item, details: updateLine(item.details, line, text) }))
      : field(item.title, (title) => update({ ...item, title }));
  }
  for (const [i, job] of section.jobs.entries()) {
    const jobId = section.id + "/" + job.id;
    const update = (next: typeof job) => ({ ...section, jobs: setAt(section.jobs, i, next) });
    if (block === jobId) {
      if (label === "บริษัท") return field(job.company, (company) => update({ ...job, company }));
      const line = label === "ช่วงเวลา" ? 0 : Number(label?.split(" ").at(-1));
      return job.details[line] !== undefined
        ? field(job.details[line], (text) => update({ ...job, details: updateLine(job.details, line, text) }))
        : field(job.role, (role) => update({ ...job, role }));
    }
    for (const [j, project] of job.projects.entries()) {
      const projectId = jobId + "/" + project.id;
      const updateProject = (next: typeof project) => update({ ...job, projects: setAt(job.projects, j, next) });
      if (block === projectId) return field(project.name, (name) => updateProject({ ...project, name }));
      const line = Number(block.slice(projectId.length + 1));
      if (block.startsWith(projectId + "/") && project.bullets[line] !== undefined) {
        return field(project.bullets[line], (text) => updateProject({ ...project, bullets: updateLine(project.bullets, line, text) }));
      }
    }
  }
}
