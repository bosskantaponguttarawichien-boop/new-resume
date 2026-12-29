import { savePhoto } from "@/lib/load-resume";
import { photoSchema } from "@/lib/photo";
import { hasSession } from "@/lib/session";

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Saves the cropped photo, or removes it. */
export async function PUT(request: Request) {
  if (!(await hasSession())) return fail(401, "หมดเวลาใช้งาน กรุณาเปิดหน้าใหม่แล้วใส่ PIN");

  const body = photoSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "รูปไม่ถูกต้อง");

  try {
    await savePhoto(body.data.photo);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Saving the photo failed:", error);
    return fail(502, "ที่เก็บข้อมูลไม่ตอบรับ");
  }
}
