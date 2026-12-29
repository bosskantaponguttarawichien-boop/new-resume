import { fail, whenUnlocked } from "@/lib/api";
import { loadResume, saveResume } from "@/lib/content";
import { isLang, storedResumeSchema } from "@/lib/resume";

const MAX_BYTES = 200_000;

function parse(text: string) {
  try {
    return storedResumeSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

/** Saves a resume, unless another device saved a newer one in the meantime. */
export function PUT(request: Request, { params }: RouteContext<"/api/resume/[lang]">) {
  return whenUnlocked(async () => {
    const { lang } = await params;
    if (!isLang(lang)) return fail(404, "ไม่มีภาษานี้");

    const text = await request.text();
    if (text.length > MAX_BYTES) return fail(413, "เนื้อหายาวเกินไป");
    const body = parse(text);
    if (body?.resume.lang !== lang) return fail(400, "ข้อมูลไม่ถูกต้อง");

    const etag = await saveResume(body.resume, body.etag);
    if (etag) return Response.json({ etag });
    return Response.json({ current: await loadResume(lang) }, { status: 409 });
  });
}
