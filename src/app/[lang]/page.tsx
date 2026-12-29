import { notFound } from "next/navigation";
import { PinForm } from "@/components/pin-form";
import { ResumeApp } from "@/components/resume-app";
import { loadPhoto, loadResume, loadSettings } from "@/lib/load-resume";
import { isLang } from "@/lib/resume";
import { pageViewport } from "@/lib/page-viewport";
import { hasSession } from "@/lib/session";
import { themeFonts } from "./theme-fonts";
import "./themes.css";

export const generateViewport = pageViewport;

export default async function ResumePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (!(await hasSession())) return <PinForm />;

  const [stored, settings, photo] = await Promise.all([
    loadResume(lang),
    loadSettings(),
    loadPhoto(),
  ]);
  return (
    // public/sw.js looks for this name to tell the resume from the PIN form.
    <div data-private-page className={themeFonts}>
      <ResumeApp stored={stored} settings={settings} photo={photo} />
    </div>
  );
}
