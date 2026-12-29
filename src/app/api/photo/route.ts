import { done, fail, whenUnlocked } from "@/lib/api";
import { savePhoto } from "@/lib/content";
import { photoSchema } from "@/lib/photo";

/** Saves the cropped photo, or removes it. */
export function PUT(request: Request) {
  return whenUnlocked(async () => {
    const body = photoSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(400, "รูปไม่ถูกต้อง");
    await savePhoto(body.data.photo);
    return done();
  });
}
