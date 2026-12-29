import { saveSettings } from "@/lib/load-resume";
import { hasSession } from "@/lib/session";
import { settingsSchema } from "@/lib/themes";

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Saves the chosen theme. */
export async function PUT(request: Request) {
  if (!(await hasSession())) return fail(401, "หมดเวลาใช้งาน กรุณาเปิดหน้าใหม่แล้วใส่ PIN");

  const body = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "ข้อมูลไม่ถูกต้อง");

  try {
    await saveSettings(body.data);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Saving the settings failed:", error);
    return fail(502, "ที่เก็บข้อมูลไม่ตอบรับ");
  }
}
