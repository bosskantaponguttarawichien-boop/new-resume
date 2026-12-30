"use client";

import { newSection, plainText, replaceText, sectionNames } from "@/lib/builder";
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
              <fieldset key={job.id}>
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
                    <fieldset key={project.id}>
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
          <button
            type="button"
            onClick={() =>
              change({
                ...section,
                jobs: [
                  ...section.jobs,
                  { id: crypto.randomUUID(), role: "", company: "", details: ["", ""], projects: [] },
                ],
              })
            }
          >
            + เพิ่มประสบการณ์
          </button>
        </>
      );
    case "education":
      return (
        <>
          {section.items.map((item, i) => {
            const update = (patch: Partial<typeof item>) =>
              change({ ...section, items: at(section.items, i, { ...item, ...patch }) });
            return (
              <fieldset key={i}>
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
          <button
            type="button"
            onClick={() => change({ ...section, items: [...section.items, { title: "", details: [""] }] })}
          >
            + เพิ่มการศึกษา
          </button>
        </>
      );
    case "labels":
      return (
        <>
          {section.items.map((item, i) => {
            const update = (patch: Partial<typeof item>) =>
              change({ ...section, items: at(section.items, i, { ...item, ...patch }) });
            return (
              <fieldset key={i}>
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
          <button
            type="button"
            onClick={() => change({ ...section, items: [...section.items, { label: "", value: "" }] })}
          >
            + เพิ่มรายการ
          </button>
        </>
      );
  }
}

export function SectionForm({
  resume,
  part,
  select,
  change,
  preview,
}: {
  resume: Resume;
  part: string;
  select: (id: string) => void;
  change: (resume: Resume) => void;
  preview: () => void;
}) {
  const section = resume.sections.find((s) => s.id === part);
  const update = (next: Section) =>
    change({ ...resume, sections: resume.sections.map((s) => (s.id === next.id ? next : s)) });
  return (
    <section className="section-form no-print" aria-label="กรอกข้อมูลเรซูเม่">
      <div className="form-top">
        <h2>กรอกข้อมูล</h2>
        <button type="button" onClick={preview}>
          ดูตัวอย่าง A4
        </button>
      </div>
      <label className="builder-field">
        เลือกหัวข้อ
        <select value={section?.id ?? "name"} onChange={(e) => select(e.target.value)}>
          <option value="name">โปรไฟล์</option>
          {resume.sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.heading || "(ไม่มีหัวข้อ)"}
              {s.hidden ? " · ซ่อน" : ""}
            </option>
          ))}
        </select>
      </label>
      {section ? (
        <>
          <Field
            label="ชื่อหัวข้อ"
            value={section.heading}
            change={(heading) => update({ ...section, heading })}
          />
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
      <label className="builder-field">
        เพิ่มหัวข้อใหม่
        <select
          value=""
          onChange={(e) => {
            const added = newSection(e.target.value as SectionType, resume.lang);
            change({ ...resume, sections: [...resume.sections, added] });
            select(added.id);
          }}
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
