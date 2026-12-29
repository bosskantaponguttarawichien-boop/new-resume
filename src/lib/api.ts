import "server-only";
import { hasSession } from "./session";

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Answers only on an unlocked device, and says so when the store fails. */
export async function whenUnlocked(
  answer: () => Promise<Response>,
  storeProblem = "ที่เก็บข้อมูลไม่ตอบรับ",
) {
  if (!(await hasSession())) return fail(401, "หมดเวลาใช้งาน กรุณาเปิดหน้าใหม่แล้วใส่ PIN");
  try {
    return await answer();
  } catch (error) {
    console.error("The store failed:", error);
    return fail(502, storeProblem);
  }
}

export const done = () => new Response(null, { status: 204 });
