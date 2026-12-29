import { z } from "zod";

export const LANGS = ["th", "en"] as const;
export type Lang = (typeof LANGS)[number];

const sectionBase = {
  id: z.string().min(1),
  heading: z.string(),
  hidden: z.boolean().default(false),
  startOnNewPage: z.boolean().default(false),
};

const projectSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  bullets: z.array(z.string()),
});

const jobSchema = z.object({
  id: z.string().min(1),
  role: z.string(),
  company: z.string(),
  details: z.array(z.string()),
  projects: z.array(projectSchema),
});

export const sectionSchema = z.discriminatedUnion("type", [
  z.object({ ...sectionBase, type: z.literal("text"), text: z.string() }),
  z.object({
    ...sectionBase,
    type: z.literal("labels"),
    items: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
  z.object({ ...sectionBase, type: z.literal("experience"), jobs: z.array(jobSchema) }),
  z.object({
    ...sectionBase,
    type: z.literal("education"),
    items: z.array(z.object({ title: z.string(), details: z.array(z.string()) })),
  }),
]);

export const resumeSchema = z.object({
  lang: z.enum(LANGS),
  name: z.string(),
  title: z.string(),
  contact: z.string(),
  sections: z.array(sectionSchema),
});

export type Resume = z.infer<typeof resumeSchema>;
