import { z } from "zod";

export const LANGS = ["th", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Only links that are safe to click: never "javascript:" and the like. */
export const SAFE_HREF = /^(https?:\/\/|mailto:|tel:)\S+$/i;

const runSchema = z.object({
  text: z.string().min(1),
  bold: z.literal(true).optional(),
  href: z.string().max(2000).regex(SAFE_HREF).optional(),
});
export type Run = z.infer<typeof runSchema>;

/** Plain text stays a plain string; only text with bold or links is a list of runs. */
const richTextSchema = z.union([z.string(), z.array(runSchema)]);
export type RichText = z.infer<typeof richTextSchema>;

export const toRuns = (text: RichText): Run[] =>
  typeof text !== "string" ? text : text ? [{ text }] : [];

export function fromRuns(runs: Run[]): RichText {
  return runs.some((run) => run.bold || run.href) ? runs : runs.map((run) => run.text).join("");
}

export const isBlank = (text: RichText) => toRuns(text).every((run) => !run.text.trim());

const sectionBase = {
  id: z.string().min(1),
  heading: z.string(),
  hidden: z.boolean().default(false),
  startOnNewPage: z.boolean().default(false),
};

const projectSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  bullets: z.array(richTextSchema),
});

const jobSchema = z.object({
  id: z.string().min(1),
  role: z.string(),
  company: z.string(),
  details: z.array(richTextSchema),
  projects: z.array(projectSchema),
});

const sectionSchema = z.discriminatedUnion("type", [
  z.object({ ...sectionBase, type: z.literal("text"), text: richTextSchema }),
  z.object({
    ...sectionBase,
    type: z.literal("labels"),
    items: z.array(z.object({ label: z.string(), value: richTextSchema })),
  }),
  z.object({ ...sectionBase, type: z.literal("experience"), jobs: z.array(jobSchema) }),
  z.object({
    ...sectionBase,
    type: z.literal("education"),
    items: z.array(z.object({ title: z.string(), details: z.array(richTextSchema) })),
  }),
]);

export const layoutSchema = z.object({
  spacing: z.enum(["compact", "normal", "loose"]).optional(),
  font: z.enum(["sans", "serif", "prompt"]).optional(),
  namePt: z.number().int().min(14).max(32).optional(),
  headingPt: z.number().int().min(10).max(20).optional(),
  bodyPt: z.number().int().min(8).max(14).optional(),
  photoRoundness: z.number().int().min(0).max(100).optional(),
  photoMm: z.number().int().min(18).max(42).optional(),
  photoPosition: z.enum(["left", "center", "right"]).optional(),
});
export type DocumentLayout = z.infer<typeof layoutSchema>;
export const NEW_DRAFT = "new-draft";

export const resumeSchema = z.object({
  lang: z.enum(LANGS),
  name: z.string(),
  title: z.string(),
  contact: richTextSchema,
  sections: z.array(sectionSchema),
  layout: layoutSchema.optional(),
});

export type Resume = z.infer<typeof resumeSchema>;
export type Section = Resume["sections"][number];
export type SectionType = Section["type"];

/** A resume together with the version of the stored file it was read from. */
export const storedResumeSchema = z.object({
  resume: resumeSchema,
  etag: z.string().min(1).max(200),
});
export type StoredResume = z.infer<typeof storedResumeSchema>;

export const isLang = (value: string): value is Lang => LANGS.includes(value as Lang);
