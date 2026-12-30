import { fromRuns, toRuns, type Lang, type RichText, type Section, type SectionType } from "./resume";

export const sectionNames = {
  th: { text: "แนะนำตัว", experience: "ประสบการณ์ทำงาน", education: "การศึกษา", labels: "ทักษะ" },
  en: { text: "Profile", experience: "Experience", education: "Education", labels: "Skills" },
};

export function newSection(type: SectionType, lang: Lang): Section {
  const base = {
    id: crypto.randomUUID(),
    heading: sectionNames[lang][type],
    hidden: false,
    startOnNewPage: false,
  };
  switch (type) {
    case "text":
      return { ...base, type, text: "" };
    case "experience":
      return { ...base, type, jobs: [] };
    case "education":
      return { ...base, type, items: [] };
    case "labels":
      return { ...base, type, items: [] };
  }
}

export const plainText = (value: RichText) =>
  toRuns(value)
    .map((r) => r.text)
    .join("");

/** Preserve untouched links and bold text when a form edits part of a rich text line. */
export function replaceText(value: RichText, next: string): RichText {
  if (typeof value === "string") return next;
  const old = plainText(value);
  if (old === next) return value;
  let left = 0;
  while (left < Math.min(old.length, next.length) && old[left] === next[left]) left++;
  let right = 0;
  while (right < Math.min(old.length, next.length) - left && old.at(-1 - right) === next.at(-1 - right))
    right++;
  function slice(start: number, end: number) {
    let offset = 0;
    return toRuns(value).flatMap((run) => {
      const text = run.text.slice(Math.max(0, start - offset), Math.max(0, end - offset));
      offset += run.text.length;
      return text ? [{ ...run, text }] : [];
    });
  }
  const inserted = next.slice(left, next.length - right);
  return fromRuns([
    ...slice(0, left),
    ...(inserted ? [{ text: inserted }] : []),
    ...slice(old.length - right, old.length),
  ]);
}

export const addLabels = { experience: "+ เพิ่มงาน", education: "+ เพิ่มการศึกษา", labels: "+ เพิ่มทักษะ" };

export function appendItem(section: Section): Section {
  switch (section.type) {
    case "experience":
      return { ...section, jobs: [...section.jobs, { id: crypto.randomUUID(), role: "", company: "", details: ["", ""], projects: [] }] };
    case "education":
      return { ...section, items: [...section.items, { title: "", details: [""] }] };
    case "labels":
      return { ...section, items: [...section.items, { label: "", value: "" }] };
    case "text":
      return section;
  }
}
