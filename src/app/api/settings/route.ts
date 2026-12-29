import { done, fail, whenUnlocked } from "@/lib/api";
import { saveSettings } from "@/lib/content";
import { settingsSchema } from "@/lib/themes";

/** Saves the chosen theme. */
export function PUT(request: Request) {
  return whenUnlocked(async () => {
    const body = settingsSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(400, "ข้อมูลไม่ถูกต้อง");
    await saveSettings(body.data);
    return done();
  });
}
