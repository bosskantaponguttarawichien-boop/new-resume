import { notFound } from "next/navigation";
import { PinForm } from "@/components/pin-form";
import { ResumeApp } from "@/components/resume-app";
import { loadResume } from "@/lib/load-resume";
import { isLang } from "@/lib/resume";
import { hasSession } from "@/lib/session";

export default async function ResumePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (!(await hasSession())) return <PinForm />;

  return <ResumeApp stored={await loadResume(lang)} />;
}
