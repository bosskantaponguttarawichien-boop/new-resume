import { z } from "zod";
import { clearAttempts, takeAttempt } from "@/lib/attempts";
import { createSession, deleteSession, isPinConfigured, verifyPin } from "@/lib/session";

const bodySchema = z.object({ pin: z.string().min(1).max(64) });

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Unlock with the PIN. */
export async function POST(request: Request) {
  if (!isPinConfigured()) return fail(503, "ยังไม่ได้ตั้ง PIN บน server");

  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!takeAttempt(client)) return fail(429, "ใส่ PIN ผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่");

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success || !(await verifyPin(body.data.pin))) return fail(401, "PIN ไม่ถูกต้อง");

  clearAttempts(client);
  await createSession();
  return new Response(null, { status: 204 });
}

/** Lock this device. */
export async function DELETE() {
  await deleteSession();
  return new Response(null, { status: 204 });
}
