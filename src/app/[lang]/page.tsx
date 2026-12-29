import { notFound } from "next/navigation";
import { PinForm } from "@/components/pin-form";
import { ResumeApp } from "@/components/resume-app";
import { loadResume } from "@/lib/load-resume";
import { isLang } from "@/lib/resume";
import { pageViewport } from "@/lib/page-viewport";
import { hasSession } from "@/lib/session";

export const generateViewport = pageViewport;

export default async function ResumePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (!(await hasSession())) return <PinForm />;

  return (
    // public/sw.js looks for this name to tell the resume from the PIN form.
    <div data-private-page>
      <ResumeApp stored={await loadResume(lang)} />
    </div>
  );
}
