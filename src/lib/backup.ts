import { z } from "zod";
import { photoSchema } from "./photo";
import { resumeSchema } from "./resume";
import { settingsSchema } from "./themes";

/** Everything the app stores, in one file. */
export const backupSchema = z
  .object({
    app: z.literal("new-resume"),
    version: z.literal(1),
    savedAt: z.iso.datetime(),
    resumes: z.object({ th: resumeSchema, en: resumeSchema }),
    settings: settingsSchema,
    photo: photoSchema.shape.photo,
  })
  .refine(({ resumes }) => resumes.th.lang === "th" && resumes.en.lang === "en");
export type Backup = z.infer<typeof backupSchema>;

/** Larger than any backup can get, and below what the server accepts. */
export const MAX_BACKUP_BYTES = 2_000_000;

export function parseBackup(text: string): Backup | null {
  if (text.length > MAX_BACKUP_BYTES) return null;
  try {
    return backupSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}
