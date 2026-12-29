export const OFFLINE = "เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต";

export const sendJson = (
  method: "POST" | "PUT",
  path: string,
  body: unknown,
  options?: Pick<RequestInit, "keepalive">,
) =>
  fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...options,
  });

/** Null when the answer is not JSON, for example from the Vercel Firewall. */
export const readJson = (response: Response) => response.json().catch(() => null);

/** What went wrong, for an answer that is not ok. */
export const problemOf = (response: Response, answer: { error?: string } | null) =>
  answer?.error ?? `server ตอบ ${response.status}`;
