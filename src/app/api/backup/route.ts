import { done, fail, whenUnlocked } from "@/lib/api";
import { parseBackup } from "@/lib/backup";
import { loadBackup, restoreBackup } from "@/lib/content";

/** Everything that is stored, in one file. */
export function GET() {
  return whenUnlocked(
    async () => Response.json(await loadBackup(), { headers: { "Cache-Control": "no-store" } }),
    "อ่านข้อมูลไม่ครบ จึงยังไม่ได้สำรอง",
  );
}

/** Replaces everything that is stored with a backup. */
export function PUT(request: Request) {
  return whenUnlocked(async () => {
    const backup = parseBackup(await request.text());
    if (!backup) return fail(400, "ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้");
    await restoreBackup(backup);
    return done();
  }, "ที่เก็บข้อมูลไม่ตอบรับ อาจกู้คืนไปแค่บางส่วน กรุณาลองอีกครั้ง");
}
