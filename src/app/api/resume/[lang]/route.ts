import { loadResume, saveResume } from "@/lib/load-resume";
import { isLang, storedResumeSchema } from "@/lib/resume";
import { hasSession } from "@/lib/session";

const MAX_BYTES = 200_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Saves a resume, unless another device saved a newer one in the meantime. */
export async function PUT(request: Request, { params }: RouteContext<"/api/resume/[lang]">) {
  if (!(await hasSession())) return fail(401, "หมดเวลาใช้งาน กรุณาเปิดหน้าใหม่แล้วใส่ PIN");

  const { lang } = await params;
  if (!isLang(lang)) return fail(404, "ไม่มีภาษานี้");

  const text = await request.text();
  if (text.length > MAX_BYTES) return fail(413, "เนื้อหายาวเกินไป");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail(400, "ข้อมูลไม่ถูกต้อง");
  }
  const body = storedResumeSchema.safeParse(json);
  if (!body.success || body.data.resume.lang !== lang) return fail(400, "ข้อมูลไม่ถูกต้อง");

  try {
    const etag = await saveResume(body.data.resume, body.data.etag);
    if (etag) return Response.json({ etag });
    return Response.json({ current: await loadResume(lang) }, { status: 409 });
  } catch (error) {
    console.error("Saving failed:", error);
    return fail(502, "ที่เก็บข้อมูลไม่ตอบรับ");
  }
}
