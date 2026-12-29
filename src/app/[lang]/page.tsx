import { notFound } from "next/navigation";
import { PinForm } from "@/components/pin-form";
import { ResumeViewer } from "@/components/resume-viewer";
import { loadResume } from "@/lib/load-resume";
import { LANGS, type Lang } from "@/lib/resume";
import { hasSession } from "@/lib/session";

export default async function ResumePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!LANGS.includes(lang as Lang)) notFound();
  if (!(await hasSession())) return <PinForm />;

  return <ResumeViewer resume={await loadResume(lang as Lang)} />;
}
