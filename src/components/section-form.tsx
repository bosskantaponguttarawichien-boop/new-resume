"use client";

import { useEffect, useRef } from "react";
import { addLabels, appendItem, newSection, plainText, replaceText, sectionNames } from "@/lib/builder";
import type { Resume, RichText, Section, SectionType } from "@/lib/resume";

function Field({
  label,
  value,
  change,
  multiline,
  hint,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  multiline?: boolean;
  hint?: string;
}) {
  return (
    <label className="builder-field">
      <span>{label}</span>
      {multiline ? (
        <textarea rows={3} value={value} placeholder={hint} onChange={(e) => change(e.target.value)} />
      ) : (
        <input value={value} placeholder={hint} onChange={(e) => change(e.target.value)} />
      )}
    </label>
  );
}

function RichField({
  label,
  value,
  change,
  hint,
}: {
  label: string;
  value: RichText;
  change: (value: RichText) => void;
  hint?: string;
}) {
  return (
    <Field
      label={label}
      value={plainText(value)}
      multiline
      hint={hint}
      change={(text) => change(replaceText(value, text))}
    />
  );
}

function at<T>(items: T[], index: number, value: T) {
  return items.map((item, i) => (i === index ? value : item));
}

function Lines({
  label,
  lines,
  change,
  hint,
}: {
  label: string;
  lines: RichText[];
  change: (lines: RichText[]) => void;
  hint?: string;
}) {
  return (
    <>
      {lines.map((line, i) => (
        <RichField
          key={i}
          label={label + " " + (i + 1)}
          value={line}
          hint={hint}
          change={(value) => change(at(lines, i, value))}
        />
      ))}
      <button type="button" onClick={() => change([...lines, ""])}>
        + เพิ่ม{label}
      </button>
    </>
  );
}

function SectionFields({ section, change }: { section: Section; change: (section: Section) => void }) {
  switch (section.type) {
    case "text":
      return (
        <RichField
          label="เนื้อหา"
          value={section.text}
          change={(text) => change({ ...section, text })}
          hint="งานที่ถนัด ประสบการณ์ และตำแหน่งที่สนใจ"
        />
      );
    case "experience":
      return (
        <>
          {section.jobs.map((job, i) => {
            const update = (patch: Partial<typeof job>) =>
              change({ ...section, jobs: at(section.jobs, i, { ...job, ...patch }) });
            return (
              <fieldset key={job.id} data-form-block={section.id + "/" + job.id}>
                <legend>งานที่ {i + 1}</legend>
                <Field label="ตำแหน่งงาน" value={job.role} change={(role) => update({ role })} />
                <Field label="บริษัท" value={job.company} change={(company) => update({ company })} />
                <Field
                  label="ช่วงเวลา"
                  value={plainText(job.details[0] ?? "")}
                  hint="เช่น ม.ค. 2023 – ปัจจุบัน"
                  change={(v) =>
                    update({ details: [replaceText(job.details[0] ?? "", v), ...job.details.slice(1)] })
                  }
                />
                <Lines
                  label="ผลงาน"
                  lines={job.details.slice(1)}
                  hint="คุณทำอะไร และช่วยให้อะไรดีขึ้น? เช่น ลดเวลารับออเดอร์จาก 3 นาทีเหลือ 1 นาที"
                  change={(lines) => update({ details: [job.details[0] ?? "", ...lines] })}
                />
                {job.projects.map((project, j) => {
                  const set = (patch: Partial<typeof project>) =>
                    update({ projects: at(job.projects, j, { ...project, ...patch }) });
                  return (
                    <fieldset key={project.id} data-form-block={[section.id, job.id, project.id].join("/")}>
                      <legend>โปรเจกต์ {j + 1}</legend>
                      <Field label="ชื่อโปรเจกต์" value={project.name} change={(name) => set({ name })} />
                      <Lines
                        label="รายละเอียดโปรเจกต์"
                        lines={project.bullets}
                        change={(bullets) => set({ bullets })}
                      />
                    </fieldset>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    update({
                      projects: [...job.projects, { id: crypto.randomUUID(), name: "", bullets: [""] }],
                    })
                  }
                >
                  + เพิ่มโปรเจกต์
                </button>
              </fieldset>
            );
          })}
        </>
      );
    case "education":
      return (
        <>
          {section.items.map((item, i) => {
            const update = (patch: Partial<typeof item>) =>
              change({ ...section, items: at(section.items, i, { ...item, ...patch }) });
            return (
              <fieldset key={i} data-form-block={section.id + "/" + i}>
                <legend>การศึกษา {i + 1}</legend>
                <Field label="วุฒิ / สาขา" value={item.title} change={(title) => update({ title })} />
                <Lines
                  label="รายละเอียด"
                  hint="เช่น ชื่อสถาบันและปีที่จบ"
                  lines={item.details}
                  change={(details) => update({ details })}
                />
              </fieldset>
            );
          })}
        </>
      );
    case "labels":
      return (
        <>
          {section.items.map((item, i) => {
            const update = (patch: Partial<typeof item>) =>
              change({ ...section, items: at(section.items, i, { ...item, ...patch }) });
            return (
              <fieldset key={i} data-form-block={section.id + "/" + i}>
                <legend>รายการ {i + 1}</legend>
                <Field label="หมวด" value={item.label} change={(label) => update({ label })} />
                <RichField
                  label="ทักษะ / รายละเอียด"
                  value={item.value}
                  change={(value) => update({ value })}
                />
              </fieldset>
            );
          })}
        </>
      );
  }
}

export function SectionForm({
  resume,
  part,
  select,
  change,
  focus,
}: {
  resume: Resume;
  part: string;
  select: (id: string) => void;
  change: (resume: Resume) => void;
  focus: { block: string; field?: string } | null;
}) {
  const root = useRef<HTMLElement>(null);
  const section = resume.sections.find((section) => section.id === part);
  const update = (next: Section) => change({
    ...resume, sections: resume.sections.some((s) => s.id === next.id)
      ? resume.sections.map((s) => s.id === next.id ? next : s)
      : [...resume.sections, next],
  });
  const types = Object.keys(sectionNames.th) as SectionType[];
  const missing = types.filter((type) => !resume.sections.some((s) => s.type === type));
  function create(type: SectionType, withItem = false) {
    const section = newSection(type, resume.lang);
    update(withItem ? appendItem(section) : section);
    select(section.id);
    if (withItem && type !== "text") focusLast(section.id);
    else requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(type === "text" ? ".active-fields textarea" : ".active-fields input")?.focus());
  }
  function focusLast(id: string) {
    requestAnimationFrame(() => {
      const rows = root.current?.querySelectorAll<HTMLElement>(`.active-fields > fieldset[data-form-block^="${CSS.escape(id + "/")}"]`);
      rows?.[rows.length - 1]?.querySelector("input")?.focus();
    });
  }
  function add(section: Section) {
    update(appendItem(section));
    select(section.id);
    focusLast(section.id);
  }
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => {
      const panel = root.current;
      if (!panel) return;
      const containers = [...panel.querySelectorAll<HTMLElement>("[data-form-block]")];
      const group = containers.filter((el) => focus.block === el.dataset.formBlock || focus.block.startsWith(el.dataset.formBlock + "/")).at(-1);
      const field = focus.field && [...(group ?? panel).querySelectorAll<HTMLLabelElement>("label")].find((label) =>
        label.querySelector("span")?.textContent === focus.field)?.control;
      const input = field || group?.querySelector<HTMLElement>("input,textarea") || panel.querySelector<HTMLElement>(".active-fields input,.active-fields textarea");
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  function openSection(id: string) {
    select(id);
    requestAnimationFrame(() => {
      const heading = root.current?.querySelector<HTMLElement>(".active-fields h2");
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: "nearest" });
    });
  }
  const navigation = (
    <nav className="form-sections" aria-label="หัวข้อเรซูเม่">
      <button type="button" aria-current={!section ? "true" : undefined} onClick={() => openSection("name")}>โปรไฟล์</button>
      {resume.sections.map((s) => {
        const count = s.type === "experience" ? s.jobs.length : s.type === "text" ? null : s.items.length;
        return <div className="section-row" key={s.id}>
          <button type="button" aria-current={s.id === part ? "true" : undefined} onClick={() => openSection(s.id)}>
            {s.heading || "(ไม่มีหัวข้อ)"}{s.hidden && " · ซ่อน"}{count !== null && <small>{count} {s.type === "experience" ? "งาน" : "รายการ"}</small>}
          </button>
          {s.type !== "text" && <button type="button" onClick={() => add(s)}>{addLabels[s.type]}</button>}
        </div>;
      })}
      {missing.map((type) => <div key={type} className="section-row">
        <span>{sectionNames[resume.lang][type]}</span>
        <button type="button" onClick={() => create(type, true)}>{type === "text" ? "+ เขียนแนะนำตัว" : addLabels[type]}</button>
      </div>)}
    </nav>
  );
  return (
    <section ref={root} className="section-form no-print" aria-label="กรอกข้อมูลเรซูเม่">
      {section && navigation}
      <div className="active-fields">
        <h2 tabIndex={-1}>{section ? section.heading || "หัวข้อ" : "โปรไฟล์"}</h2>
        {section ? (
          <>
            <Field
              label="ชื่อหัวข้อ"
              value={section.heading}
              change={(heading) => update({ ...section, heading })}
            />
            {section.type === "experience" && section.jobs.length > 1 && <nav className="job-list" aria-label="เลือกงาน">
              {section.jobs.map((job, i) => <button type="button" key={job.id} onClick={() => {
                const group = root.current?.querySelector<HTMLElement>(`[data-form-block="${CSS.escape(section.id + "/" + job.id)}"]`);
                group?.querySelector("input")?.focus();
              }}>{job.role || job.company || `งานที่ ${i + 1}`}</button>)}
            </nav>}
            <SectionFields section={section} change={update} />
          </>
        ) : (
          <>
            <Field label="ชื่อและนามสกุล" value={resume.name} change={(name) => change({ ...resume, name })} />
            <Field label="ตำแหน่งที่สมัคร" value={resume.title} change={(title) => change({ ...resume, title })} />
            <RichField
              label="ช่องทางติดต่อ"
              value={resume.contact}
              hint="อีเมล | เบอร์โทร | เว็บไซต์"
              change={(contact) => change({ ...resume, contact })}
            />
          </>
        )}
      </div>
      {!section && navigation}
      <label className="builder-field">
        เพิ่มหัวข้อใหม่
        <select
          value=""
          onChange={(e) => create(e.target.value as SectionType)}
        >
          <option value="" disabled>
            เลือกประเภทหัวข้อ
          </option>
          {Object.entries(sectionNames.th).map(([type, name]) => (
            <option key={type} value={type}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
