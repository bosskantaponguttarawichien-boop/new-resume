import "server-only";
import { backupSchema, type Backup } from "./backup";
import { photoSchema, type Photo } from "./photo";
import { LANGS, NEW_DRAFT, resumeSchema, type Lang, type Resume, type StoredResume } from "./resume";
import { hasSession } from "./session";
import { store } from "./store";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "./themes";

const SETTINGS = "settings.json";
const PHOTO = "photo.json";
const fileName = (lang: Lang) => `resume-${lang}.json`;
const pretty = (value: unknown) => JSON.stringify(value, null, 2);

/** Checks the session itself, so nothing here can forget to. */
async function openStore() {
  if (!(await hasSession())) throw new Error("Not signed in");
  return store();
}

export async function loadResume(lang: Lang): Promise<StoredResume> {
  const file = await (await openStore()).read(fileName(lang));
  if (!file) return { resume: { lang, name: "", title: "", contact: "", sections: [] }, etag: NEW_DRAFT };
  const { text, etag } = file;
  return { resume: resumeSchema.parse(JSON.parse(text)), etag };
}

/** Returns the new version, or null when the stored file is no longer version `etag`. */
export async function saveResume(resume: Resume, etag: string) {
  return (await openStore()).write(fileName(resume.lang), pretty(resume), etag);
}

/** The resume matters more than its looks, so this never stops the page from opening. */
async function readExtra<T>(name: string, parse: (json: unknown) => T, missing: T): Promise<T> {
  const store = await openStore();
  try {
    const text = await store.readLoose(name);
    return text === null ? missing : parse(JSON.parse(text));
  } catch (error) {
    console.error(`Reading ${name} failed:`, error);
    return missing;
  }
}

export const loadSettings = () =>
  readExtra<Settings>(SETTINGS, (json) => settingsSchema.parse(json), DEFAULT_SETTINGS);

export const loadPhoto = () =>
  readExtra<Photo>(PHOTO, (json) => photoSchema.parse(json).photo, null);

export async function saveSettings(settings: Settings) {
  await (await openStore()).writeLoose(SETTINGS, pretty(settings));
}

export async function savePhoto(photo: Photo) {
  await (await openStore()).writeLoose(PHOTO, JSON.stringify({ photo }));
}

/** Unlike the page, this fails when anything cannot be read: a backup has to be complete. */
export async function loadBackup(): Promise<Backup> {
  const store = await openStore();
  const [th, en, settings, photo] = await Promise.all([
    loadResume("th"),
    loadResume("en"),
    store.readLoose(SETTINGS),
    store.readLoose(PHOTO),
  ]);
  return backupSchema.parse({
    app: "new-resume",
    version: 1,
    savedAt: new Date().toISOString(),
    resumes: { th: th.resume, en: en.resume },
    settings: settings === null ? DEFAULT_SETTINGS : JSON.parse(settings),
    photo: photo === null ? null : JSON.parse(photo).photo,
  });
}

/** Trying again after a failure is safe: it writes the same files once more. */
export async function restoreBackup({ resumes, settings, photo }: Backup) {
  const store = await openStore();
  await Promise.all([
    ...LANGS.map((lang) => store.writeLoose(fileName(lang), pretty(resumes[lang]))),
    saveSettings(settings),
    savePhoto(photo),
  ]);
}
