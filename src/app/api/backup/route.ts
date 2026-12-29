import { parseBackup } from "@/lib/backup";
import { loadBackup, restoreBackup } from "@/lib/load-resume";
import { hasSession } from "@/lib/session";

const fail = (status: number, error: string) => Response.json({ error }, { status });
const SIGNED_OUT = "หมดเวลาใช้งาน กรุณาเปิดหน้าใหม่แล้วใส่ PIN";

/** Everything that is stored, in one file. */
export async function GET() {
  if (!(await hasSession())) return fail(401, SIGNED_OUT);
  try {
    return Response.json(await loadBackup(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Making a backup failed:", error);
    return fail(502, "อ่านข้อมูลไม่ครบ จึงยังไม่ได้สำรอง");
  }
}

/** Replaces everything that is stored with a backup. */
export async function PUT(request: Request) {
  if (!(await hasSession())) return fail(401, SIGNED_OUT);

  const backup = parseBackup(await request.text());
  if (!backup) return fail(400, "ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้");

  try {
    await restoreBackup(backup);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Restoring a backup failed:", error);
    return fail(502, "ที่เก็บข้อมูลไม่ตอบรับ อาจกู้คืนไปแค่บางส่วน กรุณาลองอีกครั้ง");
  }
}
